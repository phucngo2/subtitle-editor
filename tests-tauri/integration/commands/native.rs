use crate::commands::{
    export::{export_snapshot, extract_audio, ffmpeg_hwaccels},
    ffmpeg::ffmpeg_status,
    fonts::{SystemFonts, read_system_font, scan_system_fonts},
    frames::detect_frame_times,
    keyframes::detect_keyframes,
};
use crate::helpers::ffmpeg::status_for;
use crate::utils::tools::resolve_tool;
use std::{
    path::PathBuf,
    process::Command,
    sync::atomic::{AtomicUsize, Ordering},
};
use tauri::{Manager, ipc::IpcResponse};

struct MediaFixture(PathBuf);

impl MediaFixture {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("target")
            .join("test-scratch")
            .join(format!(
                "native-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
        std::fs::create_dir_all(&dir).unwrap();
        let fixture = Self(dir);
        let ffmpeg = resolve_tool(None, "ffmpeg")
            .expect("Install FFmpeg to run native media integration tests.");
        let output = Command::new(ffmpeg)
            .args([
                "-y",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "color=c=black:s=64x64:r=5:d=1",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=1",
                "-c:v",
                "mpeg4",
                "-g",
                "2",
                "-c:a",
                "pcm_s16le",
                "-shortest",
            ])
            .arg(fixture.0.join("input.mkv"))
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        fixture
    }

    fn path(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }
}

impl Drop for MediaFixture {
    fn drop(&mut self) {
        for entry in std::fs::read_dir(&self.0).unwrap() {
            std::fs::remove_file(entry.unwrap().path()).unwrap();
        }
        std::fs::remove_dir(&self.0).unwrap();
    }
}

#[tokio::test]
async fn exports_real_snapshots_and_audio_through_tauri_commands() {
    let fixture = MediaFixture::new();
    let app = tauri::test::mock_app();
    for (name, header) in [
        ("frame.png", &b"\x89PNG"[..]),
        ("frame.jpg", &b"\xff\xd8"[..]),
    ] {
        export_snapshot(
            app.handle().clone(),
            fixture.path("input.mkv"),
            400,
            fixture.path(name),
            false,
        )
        .await
        .unwrap();
        assert!(
            std::fs::read(fixture.path(name))
                .unwrap()
                .starts_with(header)
        );
    }
    extract_audio(
        app.handle().clone(),
        fixture.path("input.mkv"),
        fixture.path("audio.wav"),
    )
    .await
    .unwrap();
    assert!(
        std::fs::read(fixture.path("audio.wav"))
            .unwrap()
            .starts_with(b"RIFF")
    );
}

#[tokio::test]
async fn reports_invalid_export_formats_and_missing_media() {
    let fixture = MediaFixture::new();
    let app = tauri::test::mock_app();
    let error = export_snapshot(
        app.handle().clone(),
        fixture.path("input.mkv"),
        0,
        fixture.path("frame.gif"),
        false,
    )
    .await
    .unwrap_err();
    assert!(error.contains("Snapshots cannot"));
    let error = extract_audio(
        app.handle().clone(),
        fixture.path("missing.mkv"),
        fixture.path("audio.wav"),
    )
    .await
    .unwrap_err();
    assert!(error.contains("missing.mkv"), "{error}");
}

#[tokio::test]
async fn probes_frame_and_keyframe_times_through_tauri_commands() {
    let fixture = MediaFixture::new();
    let app = tauri::test::mock_app();
    let frames = detect_frame_times(app.handle().clone(), fixture.path("input.mkv"))
        .await
        .unwrap();
    assert_eq!(frames, vec![0.0, 0.2, 0.4, 0.6, 0.8]);
    let keys = detect_keyframes(app.handle().clone(), fixture.path("input.mkv"))
        .await
        .unwrap();
    assert_eq!(keys, vec![0.0, 0.4, 0.8]);
    for result in [
        detect_frame_times(app.handle().clone(), fixture.path("missing.mkv")).await,
        detect_keyframes(app.handle().clone(), fixture.path("missing.mkv")).await,
    ] {
        assert!(result.unwrap_err().contains("missing.mkv"));
    }
}

#[tokio::test]
async fn reports_system_ffmpeg_status_and_hardware_methods() {
    let app = tauri::test::mock_app();
    let status = ffmpeg_status(app.handle().clone()).await.unwrap();
    assert!(status.ffmpeg_path.is_some());
    assert!(status.ffprobe_path.is_some());
    assert!(!status.downloaded);
    let methods = ffmpeg_hwaccels(app.handle().clone()).await.unwrap();
    assert!(methods.iter().all(|method| !method.is_empty()));
}

#[tokio::test]
async fn download_command_reports_an_invalid_app_directory_without_network_access() {
    use tauri::test::{mock_builder, mock_context, noop_assets};
    let fixture = MediaFixture::new();
    let root = fixture.0.join("not-a-directory");
    std::fs::write(&root, b"file").unwrap();
    let mut context = mock_context(noop_assets());
    context.config_mut().app.app_directories_override =
        Some(tauri::utils::config::AppDirectoriesOverride::Root(root));
    let app = mock_builder().build(context).unwrap();
    let error = crate::commands::ffmpeg::download_ffmpeg(app.handle().clone())
        .await
        .err()
        .unwrap();
    assert!(!error.is_empty());
    assert!(!fixture.0.join("not-a-directory").is_dir());
}

#[test]
fn recognizes_tools_in_the_download_folder() {
    let fixture = MediaFixture::new();
    for tool in ["ffmpeg", "ffprobe"] {
        let source = resolve_tool(None, tool).unwrap();
        let source = if source.is_absolute() {
            source
        } else {
            std::env::split_paths(&std::env::var_os("PATH").unwrap())
                .map(|dir| dir.join(&source))
                .find(|path| path.is_file())
                .unwrap()
        };
        std::fs::copy(
            source,
            fixture
                .0
                .join(format!("{tool}{}", std::env::consts::EXE_SUFFIX)),
        )
        .unwrap();
    }
    let status = status_for(&fixture.0);
    assert!(status.downloaded);
    assert!(PathBuf::from(status.ffmpeg_path.unwrap()).starts_with(&fixture.0));
    assert!(PathBuf::from(status.ffprobe_path.unwrap()).starts_with(&fixture.0));
}

#[tokio::test]
async fn scans_and_reads_system_fonts_through_tauri_state() {
    let app = tauri::test::mock_app();
    app.manage(SystemFonts::default());
    let fonts = scan_system_fonts(app.state()).await.unwrap();
    assert!(!fonts.is_empty());
    let response = read_system_font(0, app.state())
        .await
        .unwrap()
        .body()
        .unwrap();
    assert!(matches!(response, tauri::ipc::InvokeResponseBody::Raw(bytes) if !bytes.is_empty()));
    assert!(read_system_font(usize::MAX, app.state()).await.is_err());
}

#[test]
fn uploads_pcm_and_runs_lua_through_the_ipc_boundary() {
    use tauri::{
        ipc::{CallbackFn, InvokeBody},
        test::{INVOKE_KEY, get_ipc_response, mock_builder, mock_context, noop_assets},
        webview::InvokeRequest,
    };

    let app = mock_builder()
        .invoke_handler(tauri::generate_handler![
            crate::commands::automation::set_lua_samples,
            crate::commands::automation::run_lua_macro
        ])
        .build(mock_context(noop_assets()))
        .unwrap();
    let webview = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    let invoke = |cmd: &str, body: InvokeBody| {
        get_ipc_response(
            &webview,
            InvokeRequest {
                cmd: cmd.into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: "tauri://localhost".parse().unwrap(),
                body,
                headers: Default::default(),
                invoke_key: INVOKE_KEY.into(),
            },
        )
    };
    assert!(invoke("set_lua_samples", InvokeBody::Json(serde_json::json!({}))).is_err());
    invoke(
        "set_lua_samples",
        InvokeBody::Raw(vec![0xff, 0x7f, 0x00, 0x80]),
    )
    .unwrap();
    let input = r#"{"fps":25,"selected":["a"],"lines":[{"class":"dialogue","id":"a","layer":0,"start_time":0,"end_time":1000,"style":"Default","actor":"","margin_l":0,"margin_r":0,"margin_t":0,"margin_b":0,"effect":"","text":"","comment":false}]}"#;
    let code = r#"aegisub.register_macro("Samples", "", function(subs, sel)
        subs[sel[1]].text = __host_media("samples", 0, 2)
    end)"#;
    let result: String = invoke(
        "run_lua_macro",
        InvokeBody::Json(serde_json::json!({
            "code": code, "macroIndex": 0, "input": input, "media": {"hasSamples": true},
        })),
    )
    .unwrap()
    .deserialize()
    .unwrap();
    assert!(result.contains(r#""text":"32767,-32768""#), "{result}");
    let result: String = invoke(
        "run_lua_macro",
        InvokeBody::Json(serde_json::json!({
            "code": code, "macroIndex": 0, "input": input, "media": {},
        })),
    )
    .unwrap()
    .deserialize()
    .unwrap();
    assert!(result.contains(r#""text":"""#), "{result}");
    assert!(
        invoke(
            "run_lua_macro",
            InvokeBody::Json(serde_json::json!({
                "code": "invalid lua syntax", "macroIndex": 0, "input": input, "media": {},
            }))
        )
        .is_err()
    );
}

#[cfg(unix)]
#[test]
fn preserves_process_stderr_and_reports_failures_without_stderr() {
    use crate::commands::{export::run_ffmpeg, frames::probe_blocking, keyframes::detect_blocking};
    use std::os::unix::fs::PermissionsExt;
    let fixture = MediaFixture::new();
    for error in ["echo 'tool failed' >&2\nexit 1", "exit 1"] {
        for tool in ["ffmpeg", "ffprobe"] {
            let path = fixture.0.join(tool);
            std::fs::write(&path, format!("#!/bin/sh\nif [ \"$1\" = \"-version\" ]; then\n echo '{tool} version 7.0'\n exit 0\nfi\n{error}\n")).unwrap();
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        let errors = [
            run_ffmpeg(Some(&fixture.0), &[]).unwrap_err(),
            detect_blocking("input", Some(&fixture.0)).unwrap_err(),
            probe_blocking("input", Some(&fixture.0)).unwrap_err(),
        ];
        for message in errors {
            if error.starts_with("echo") {
                assert_eq!(message, "tool failed");
            } else {
                assert!(message.contains("could not"));
            }
        }
    }
}
