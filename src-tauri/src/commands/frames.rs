use std::process::Command;
use tauri::AppHandle;

use crate::commands::keyframes::parse_keyframe_times;
use crate::helpers::ffmpeg::ffmpeg_dir;
use crate::utils::tools::resolve_tool;

/// Returns the presentation time of every video frame in seconds, sorted.
/// Variable-frame-rate files have uneven gaps here, which a fixed frame rate cannot show.
/// Runs ffprobe on a worker thread because a long video has many frames.
#[tauri::command]
pub async fn detect_frame_times<R: tauri::Runtime>(
    app: AppHandle<R>,
    path: String,
) -> Result<Vec<f64>, String> {
    let dir = ffmpeg_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || probe_blocking(&path, dir.as_deref()))
        .await
        .map_err(|error| error.to_string())?
}

pub(crate) fn probe_blocking(
    path: &str,
    app_dir: Option<&std::path::Path>,
) -> Result<Vec<f64>, String> {
    let ffprobe = resolve_tool(app_dir, "ffprobe").ok_or_else(|| {
        "ffprobe was not found. Download FFmpeg in Settings > Updates to read frame timestamps."
            .to_string()
    })?;
    let output = Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "frame=pts_time",
            "-of",
            "csv=p=0",
        ])
        .arg(path)
        .output()
        .map_err(|error| error.to_string())?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "ffprobe could not read frame timestamps from this file.".to_string()
        } else {
            stderr
        });
    }
    Ok(parse_keyframe_times(&String::from_utf8_lossy(
        &output.stdout,
    )))
}
