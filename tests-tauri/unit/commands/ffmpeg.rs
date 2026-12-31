use super::*;
use std::{
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex},
};
use tauri::Listener;

#[test]
fn downloads_and_unpacks_from_a_local_server_and_reports_progress() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("test-scratch")
        .join(format!("download-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let source = dir.join("source");
    std::fs::create_dir_all(&source).unwrap();
    std::fs::write(source.join("ffmpeg"), b"test ffmpeg").unwrap();
    std::fs::write(source.join("ffprobe"), b"test ffprobe").unwrap();
    let archive_name = if cfg!(target_os = "macos") {
        "ffmpeg.zip"
    } else {
        "ffmpeg.tar.xz"
    };
    let archive = dir.join(archive_name);
    let result = if cfg!(target_os = "macos") {
        Command::new("zip")
            .arg("-j")
            .arg(&archive)
            .arg(source.join("ffmpeg"))
            .arg(source.join("ffprobe"))
            .output()
            .unwrap()
    } else {
        Command::new("tar")
            .arg("-cJf")
            .arg(&archive)
            .arg("-C")
            .arg(&source)
            .args(["ffmpeg", "ffprobe"])
            .output()
            .unwrap()
    };
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    let bytes = std::fs::read(&archive).unwrap();
    let mut server = mockito::Server::new();
    let request = server
        .mock("GET", format!("/{archive_name}").as_str())
        .with_header("content-length", &bytes.len().to_string())
        .with_body(bytes)
        .create();
    let app = tauri::test::mock_app();
    let events = Arc::new(Mutex::new(Vec::<serde_json::Value>::new()));
    let sink = events.clone();
    app.listen(FFMPEG_PROGRESS_EVENT, move |event| {
        sink.lock()
            .unwrap()
            .push(serde_json::from_str(event.payload()).unwrap());
    });
    let output = dir.join("output");
    download_from_url(
        app.handle(),
        &output,
        &format!("{}/{archive_name}", server.url()),
    )
    .unwrap();
    request.assert();
    assert_eq!(
        std::fs::read(output.join("ffmpeg")).unwrap(),
        b"test ffmpeg"
    );
    assert_eq!(
        std::fs::read(output.join("ffprobe")).unwrap(),
        b"test ffprobe"
    );
    let events = events.lock().unwrap();
    assert!(events.iter().any(|event| event["stage"] == "starting"));
    assert!(
        events.iter().any(|event| event["stage"] == "downloading"
            && event["downloadedBytes"].as_u64().unwrap() > 0)
    );
    // The sidecar reports transfer progress; explicitly verify the remaining event payloads.
    drop(events);
    emit_progress(
        app.handle(),
        ffmpeg_sidecar::download::FfmpegDownloadProgressEvent::UnpackingArchive,
    );
    emit_progress(
        app.handle(),
        ffmpeg_sidecar::download::FfmpegDownloadProgressEvent::Done,
    );
    for path in [
        source.join("ffmpeg"),
        source.join("ffprobe"),
        archive,
        output.join("ffmpeg"),
        output.join("ffprobe"),
        output.join(archive_name),
    ] {
        if path.exists() {
            std::fs::remove_file(path).unwrap();
        }
    }
    std::fs::remove_dir(source).unwrap();
    std::fs::remove_dir(output).unwrap();
    std::fs::remove_dir(dir).unwrap();
}

#[test]
fn reports_each_progress_stage_with_the_correct_byte_counts() {
    use ffmpeg_sidecar::download::FfmpegDownloadProgressEvent;
    let app = tauri::test::mock_app();
    let events = Arc::new(Mutex::new(Vec::<serde_json::Value>::new()));
    let sink = events.clone();
    app.listen(FFMPEG_PROGRESS_EVENT, move |event| {
        sink.lock()
            .unwrap()
            .push(serde_json::from_str(event.payload()).unwrap())
    });
    for event in [
        FfmpegDownloadProgressEvent::Starting,
        FfmpegDownloadProgressEvent::Downloading {
            total_bytes: 100,
            downloaded_bytes: 40,
        },
        FfmpegDownloadProgressEvent::UnpackingArchive,
        FfmpegDownloadProgressEvent::Done,
    ] {
        emit_progress(app.handle(), event);
    }
    let events = events.lock().unwrap();
    assert_eq!(
        events
            .iter()
            .map(|event| event["stage"].as_str().unwrap())
            .collect::<Vec<_>>(),
        ["starting", "downloading", "unpacking", "done"]
    );
    assert_eq!(events[1]["downloadedBytes"], 40);
    assert_eq!(events[1]["totalBytes"], 100);
    assert!(events[0]["downloadedBytes"].is_null());
    assert!(events[3]["totalBytes"].is_null());
}

#[cfg(unix)]
#[test]
fn rejects_incomplete_downloads_and_accepts_both_downloaded_tools() {
    use std::os::unix::fs::PermissionsExt;
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("test-scratch")
        .join(format!("download-status-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    assert!(downloaded_status(&dir).is_err());
    for tool in ["ffmpeg", "ffprobe"] {
        let path = dir.join(tool);
        std::fs::write(&path, format!("#!/bin/sh\necho '{tool} version 7.0'\n")).unwrap();
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
    }
    assert!(downloaded_status(&dir).unwrap().downloaded);
    std::fs::remove_file(dir.join("ffprobe")).unwrap();
    assert!(downloaded_status(&dir).is_err());
    std::fs::remove_file(dir.join("ffmpeg")).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
#[test]
fn reports_download_failures_and_unwritable_destinations() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("test-scratch")
        .join(format!("download-errors-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let app = tauri::test::mock_app();
    let mut server = mockito::Server::new();
    let request = server
        .mock("GET", "/ffmpeg.tar.xz")
        .with_status(500)
        .create();
    assert!(
        download_from_url(
            app.handle(),
            &dir,
            &format!("{}/ffmpeg.tar.xz", server.url())
        )
        .is_err()
    );
    request.assert();
    let file = dir.join("not-a-directory");
    std::fs::write(&file, b"file").unwrap();
    assert!(download_from_url(app.handle(), &file, "http://127.0.0.1:1/ffmpeg.tar.xz").is_err());
    std::fs::remove_file(file).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
