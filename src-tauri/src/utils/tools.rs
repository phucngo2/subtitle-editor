use std::path::{Path, PathBuf};

/// System directories checked after the app's own folder and PATH. macOS GUI apps do not inherit
/// the shell PATH, so Homebrew's directories are listed explicitly.
const SYSTEM_DIRS: &[&str] = &["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];

/// Finds a runnable FFmpeg tool such as `ffprobe`. Checks the app's download folder first, then
/// PATH, then the system directories above.
pub fn resolve_tool(app_dir: Option<&Path>, name: &str) -> Option<PathBuf> {
    let exe = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    let bundled = app_dir.map(|dir| dir.join(&exe));
    let on_path = PathBuf::from(&exe);
    let system = SYSTEM_DIRS.iter().map(|dir| Path::new(dir).join(&exe));
    bundled
        .into_iter()
        .chain(std::iter::once(on_path))
        .chain(system)
        .find(|candidate| runs(candidate))
}

/// Checks that a candidate binary can be spawned, using ffmpeg-sidecar's version helpers.
/// Mobile has no local FFmpeg tools, so nothing is found there.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn runs(path: &Path) -> bool {
    use ffmpeg_sidecar::ffprobe::ffprobe_version_with_path;
    use ffmpeg_sidecar::version::ffmpeg_version_with_path;
    let is_ffprobe = path
        .file_stem()
        .is_some_and(|stem| stem.to_string_lossy().starts_with("ffprobe"));
    if is_ffprobe {
        ffprobe_version_with_path(path).is_ok()
    } else {
        ffmpeg_version_with_path(path).is_ok()
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn runs(_path: &Path) -> bool {
    false
}
