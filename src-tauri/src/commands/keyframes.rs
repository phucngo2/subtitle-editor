use std::process::Command;
use tauri::AppHandle;

use crate::helpers::ffmpeg::ffmpeg_dir;
use crate::utils::tools::resolve_tool;

/// Returns the keyframe times of the first video stream in seconds, sorted and without duplicates.
/// Runs ffprobe on a worker thread so the UI stays responsive while it reads the file.
#[tauri::command]
pub async fn detect_keyframes<R: tauri::Runtime>(
    app: AppHandle<R>,
    path: String,
) -> Result<Vec<f64>, String> {
    let dir = ffmpeg_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || detect_blocking(&path, dir.as_deref()))
        .await
        .map_err(|error| error.to_string())?
}

pub(crate) fn detect_blocking(
    path: &str,
    app_dir: Option<&std::path::Path>,
) -> Result<Vec<f64>, String> {
    let ffprobe = resolve_tool(app_dir, "ffprobe").ok_or_else(|| {
        "ffprobe was not found. Download FFmpeg in Settings > Updates to detect keyframes."
            .to_string()
    })?;
    // `-skip_frame nokey` makes ffprobe decode only keyframes, so this stays fast on long videos.
    let output = Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-skip_frame",
            "nokey",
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
            "ffprobe could not read keyframes from this file.".to_string()
        } else {
            stderr
        });
    }
    Ok(parse_keyframe_times(&String::from_utf8_lossy(
        &output.stdout,
    )))
}

/// Parses one time per line. Lines that are not numbers, such as `N/A`, are skipped.
pub(crate) fn parse_keyframe_times(output: &str) -> Vec<f64> {
    let mut times: Vec<f64> = output
        .lines()
        .filter_map(|line| line.trim().trim_end_matches(',').parse::<f64>().ok())
        .filter(|time| time.is_finite() && *time >= 0.0)
        .collect();
    times.sort_by(|a, b| a.total_cmp(b));
    times.dedup();
    times
}
