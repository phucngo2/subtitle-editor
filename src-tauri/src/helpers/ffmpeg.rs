use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

use crate::utils::tools::resolve_tool;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegStatus {
    pub ffmpeg_path: Option<String>,
    pub ffprobe_path: Option<String>,
    /// True when both tools were found in the app's download folder.
    pub downloaded: bool,
}

/// The app's private folder where a downloaded FFmpeg build is unpacked.
pub fn ffmpeg_dir<R: tauri::Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join("ffmpeg"))
        .map_err(|error| error.to_string())
}

pub fn status_for(dir: &Path) -> FfmpegStatus {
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
