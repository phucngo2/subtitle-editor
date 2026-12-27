use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};

use super::tools::resolve_tool;

/// Event name for download progress, sent to the window while FFmpeg is downloading.
const PROGRESS_EVENT: &str = "ffmpeg-download-progress";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegStatus {
    pub ffmpeg_path: Option<String>,
    pub ffprobe_path: Option<String>,
    /// True when both tools were found in the app's download folder.
    pub downloaded: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegProgress {
    pub stage: &'static str,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
}

/// The app's private folder where a downloaded FFmpeg build is unpacked.
pub fn ffmpeg_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join("ffmpeg"))
        .map_err(|error| error.to_string())
}

fn status_for(dir: &Path) -> FfmpegStatus {
    let ffmpeg = resolve_tool(Some(dir), "ffmpeg");
    let ffprobe = resolve_tool(Some(dir), "ffprobe");
    let downloaded = ffmpeg.as_ref().is_some_and(|path| path.starts_with(dir))
        && ffprobe.as_ref().is_some_and(|path| path.starts_with(dir));
    FfmpegStatus {
        ffmpeg_path: ffmpeg.map(|path| path.to_string_lossy().into_owned()),
        ffprobe_path: ffprobe.map(|path| path.to_string_lossy().into_owned()),
        downloaded,
    }
}

/// Reports where ffmpeg and ffprobe are found, and whether they come from the app's download.
#[tauri::command]
pub async fn ffmpeg_status(app: AppHandle) -> Result<FfmpegStatus, String> {
    let dir = ffmpeg_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || status_for(&dir))
        .await
        .map_err(|error| error.to_string())
}

/// Downloads a static FFmpeg build into the app's folder, emitting progress events as it goes.
#[tauri::command]
pub async fn download_ffmpeg(app: AppHandle) -> Result<FfmpegStatus, String> {
    let dir = ffmpeg_dir(&app)?;
    let worker_dir = dir.clone();
    let worker_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || download_blocking(&worker_app, &worker_dir))
        .await
        .map_err(|error| error.to_string())??;
    let status = status_for(&dir);
    if !status.downloaded {
        return Err("The downloaded FFmpeg build does not include ffmpeg and ffprobe.".into());
    }
    Ok(status)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn download_blocking(app: &AppHandle, dir: &Path) -> Result<(), String> {
    use ffmpeg_sidecar::download::{
        FfmpegDownloadProgressEvent, download_ffmpeg_package_with_progress, ffmpeg_download_url,
        unpack_ffmpeg,
    };

    let url = ffmpeg_download_url().map_err(|error| error.to_string())?;
    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    emit(app, "starting", None, None);
    let archive = download_ffmpeg_package_with_progress(url, dir, |event| match event {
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
    })
    .map_err(|error| error.to_string())?;
    unpack_ffmpeg(&archive, dir).map_err(|error| error.to_string())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn download_blocking(_app: &AppHandle, _dir: &Path) -> Result<(), String> {
    Err("FFmpeg can only be downloaded on desktop.".into())
}

fn emit(app: &AppHandle, stage: &'static str, downloaded: Option<u64>, total: Option<u64>) {
    let _ = app.emit(
        PROGRESS_EVENT,
        FfmpegProgress {
            stage,
            downloaded_bytes: downloaded,
            total_bytes: total,
        },
    );
}
