use std::path::Path;
use std::process::Command;
use tauri::AppHandle;

use crate::helpers::ffmpeg::ffmpeg_dir;
use crate::utils::tools::resolve_tool;

/// Saves the video frame shown at `time_ms` to `output`. The format follows the output extension
/// (`png`, `jpg` or `jpeg`). With `hardware_decoding`, ffmpeg tries a hardware decoder first.
#[tauri::command]
pub async fn export_snapshot<R: tauri::Runtime>(
    app: AppHandle<R>,
    path: String,
    time_ms: u64,
    output: String,
    hardware_decoding: bool,
) -> Result<(), String> {
    let dir = ffmpeg_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || {
        let args = snapshot_args(&path, time_ms, &output, hardware_decoding)?;
        run_ffmpeg(dir.as_deref(), &args)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Lists the hardware decoding methods the available ffmpeg supports (for example `videotoolbox`).
/// Empty when ffmpeg is missing or none are available.
#[tauri::command]
pub async fn ffmpeg_hwaccels<R: tauri::Runtime>(app: AppHandle<R>) -> Result<Vec<String>, String> {
    let dir = ffmpeg_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(ffmpeg) = resolve_tool(dir.as_deref(), "ffmpeg") else {
            return Ok(Vec::new());
        };
        let output = Command::new(ffmpeg)
            .args(["-hide_banner", "-hwaccels"])
            .output()
            .map_err(|error| error.to_string())?;
        Ok(parse_hwaccels(&String::from_utf8_lossy(&output.stdout)))
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Reads the method names printed by `ffmpeg -hwaccels`, which follow a header line.
pub(crate) fn parse_hwaccels(output: &str) -> Vec<String> {
    output
        .lines()
        .skip_while(|line| !line.starts_with("Hardware acceleration methods"))
        .skip(1)
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect()
}

/// Writes the first audio track of `path` to `output`. The codec follows the output extension
/// (`wav`, `m4a` or `mp3`).
#[tauri::command]
pub async fn extract_audio<R: tauri::Runtime>(
    app: AppHandle<R>,
    path: String,
    output: String,
) -> Result<(), String> {
    let dir = ffmpeg_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || {
        let args = audio_args(&path, &output)?;
        run_ffmpeg(dir.as_deref(), &args)
    })
    .await
    .map_err(|error| error.to_string())?
}

pub(crate) fn run_ffmpeg(app_dir: Option<&Path>, args: &[String]) -> Result<(), String> {
    let ffmpeg = resolve_tool(app_dir, "ffmpeg").ok_or_else(|| {
        "ffmpeg was not found. Download FFmpeg in Settings > Updates to use this feature."
            .to_string()
    })?;
    let output = Command::new(ffmpeg)
        .args(args)
        .output()
        .map_err(|error| error.to_string())?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    Err(if stderr.is_empty() {
        "ffmpeg could not export from this file.".to_string()
    } else {
        stderr
    })
}

/// Builds the ffmpeg arguments for one PNG or JPEG frame. The seek comes before `-i` so ffmpeg
/// jumps near the frame instead of decoding from the start. `-hwaccel auto` must also come before
/// `-i`; ffmpeg falls back to software decoding when no hardware method works.
pub(crate) fn snapshot_args(
    path: &str,
    time_ms: u64,
    output: &str,
    hardware_decoding: bool,
) -> Result<Vec<String>, String> {
    let codec_args: &[&str] = match extension(output)?.as_str() {
        "png" => &[],
        "jpg" | "jpeg" => &["-q:v", "2"],
        other => return Err(format!("Snapshots cannot be saved as .{other}.")),
    };
    let seconds = format!("{:.3}", time_ms as f64 / 1000.0);
    let mut args = vec!["-y".to_string(), "-v".to_string(), "error".to_string()];
    if hardware_decoding {
        args.extend(["-hwaccel".to_string(), "auto".to_string()]);
    }
    args.extend([
        "-ss".to_string(),
        seconds,
        "-i".to_string(),
        path.to_string(),
        "-frames:v".to_string(),
        "1".to_string(),
        "-an".to_string(),
    ]);
    args.extend(codec_args.iter().map(|arg| arg.to_string()));
    args.push(output.to_string());
    Ok(args)
}

/// Builds the ffmpeg arguments that copy the first audio track into a WAV, M4A or MP3 file.
pub(crate) fn audio_args(path: &str, output: &str) -> Result<Vec<String>, String> {
    let codec = match extension(output)?.as_str() {
        "wav" => "pcm_s16le",
        "m4a" => "aac",
        "mp3" => "libmp3lame",
        other => return Err(format!("Audio cannot be saved as .{other}.")),
    };
    Ok(vec![
        "-y".to_string(),
        "-v".to_string(),
        "error".to_string(),
        "-i".to_string(),
        path.to_string(),
        "-vn".to_string(),
        "-map".to_string(),
        "0:a:0".to_string(),
        "-acodec".to_string(),
        codec.to_string(),
        output.to_string(),
    ])
}

fn extension(output: &str) -> Result<String, String> {
    Path::new(output)
        .extension()
        .map(|ext| ext.to_string_lossy().to_lowercase())
        .ok_or_else(|| "The output file needs an extension.".to_string())
}
