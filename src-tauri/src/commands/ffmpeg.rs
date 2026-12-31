use serde::Serialize;
use std::path::Path;
use tauri::{AppHandle, Emitter};

use crate::config::events::FFMPEG_PROGRESS_EVENT;
use crate::helpers::ffmpeg::{FfmpegStatus, ffmpeg_dir, status_for};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegProgress {
    pub stage: &'static str,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
}

/// Reports where ffmpeg and ffprobe are found, and whether they come from the app's download.
#[tauri::command]
pub async fn ffmpeg_status<R: tauri::Runtime>(app: AppHandle<R>) -> Result<FfmpegStatus, String> {
    let dir = ffmpeg_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || status_for(&dir))
        .await
        .map_err(|error| error.to_string())
}

/// Downloads a static FFmpeg build into the app's folder, emitting progress events as it goes.
#[tauri::command]
pub async fn download_ffmpeg<R: tauri::Runtime>(app: AppHandle<R>) -> Result<FfmpegStatus, String> {
    let dir = ffmpeg_dir(&app)?;
    let worker_dir = dir.clone();
    let worker_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || download_blocking(&worker_app, &worker_dir))
        .await
        .map_err(|error| error.to_string())??;
    downloaded_status(&dir)
}

fn downloaded_status(dir: &Path) -> Result<FfmpegStatus, String> {
    let status = status_for(dir);
    if !status.downloaded {
        return Err("The downloaded FFmpeg build does not include ffmpeg and ffprobe.".into());
    }
    Ok(status)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn download_blocking<R: tauri::Runtime>(app: &AppHandle<R>, dir: &Path) -> Result<(), String> {
    let url = ffmpeg_sidecar::download::ffmpeg_download_url().map_err(|error| error.to_string())?;
    download_from_url(app, dir, url)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn download_from_url<R: tauri::Runtime>(
    app: &AppHandle<R>,
    dir: &Path,
    url: &str,
) -> Result<(), String> {
    use ffmpeg_sidecar::download::{download_ffmpeg_package_with_progress, unpack_ffmpeg};

    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    emit(app, "starting", None, None);
    let archive =
        download_ffmpeg_package_with_progress(url, dir, |event| emit_progress(app, event))
            .map_err(|error| error.to_string())?;
    unpack_ffmpeg(&archive, dir).map_err(|error| error.to_string())
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn emit_progress<R: tauri::Runtime>(
    app: &AppHandle<R>,
    event: ffmpeg_sidecar::download::FfmpegDownloadProgressEvent,
) {
    use ffmpeg_sidecar::download::FfmpegDownloadProgressEvent;
    match event {
        FfmpegDownloadProgressEvent::Starting => emit(app, "starting", None, None),
        FfmpegDownloadProgressEvent::Downloading {
            total_bytes,
            downloaded_bytes,
        } => emit(
            app,
            "downloading",
            Some(downloaded_bytes),
            Some(total_bytes),
        ),
        FfmpegDownloadProgressEvent::UnpackingArchive => emit(app, "unpacking", None, None),
        FfmpegDownloadProgressEvent::Done => emit(app, "done", None, None),
    }
}

#[cfg(all(test, not(any(target_os = "android", target_os = "ios"))))]
#[path = "../../../tests-tauri/unit/commands/ffmpeg.rs"]
mod tests;

#[cfg(any(target_os = "android", target_os = "ios"))]
fn download_blocking<R: tauri::Runtime>(_app: &AppHandle<R>, _dir: &Path) -> Result<(), String> {
    Err("FFmpeg can only be downloaded on desktop.".into())
}

fn emit<R: tauri::Runtime>(
    app: &AppHandle<R>,
    stage: &'static str,
    downloaded: Option<u64>,
    total: Option<u64>,
) {
    let _ = app.emit(
        FFMPEG_PROGRESS_EVENT,
        FfmpegProgress {
            stage,
            downloaded_bytes: downloaded,
            total_bytes: total,
        },
    );
}
