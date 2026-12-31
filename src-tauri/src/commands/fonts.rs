use serde::Serialize;
use std::{
    collections::BTreeMap,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemFont {
    id: usize,
    file_name: String,
    families: Vec<String>,
}

#[derive(Default)]
pub struct SystemFonts(Mutex<Vec<(SystemFont, PathBuf)>>);

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn discover() -> Result<Vec<(SystemFont, PathBuf)>, String> {
    let mut database = fontdb::Database::new();
    database.load_system_fonts();
    collect_fonts(&database)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn collect_fonts(database: &fontdb::Database) -> Result<Vec<(SystemFont, PathBuf)>, String> {
    let mut files: BTreeMap<PathBuf, Vec<String>> = BTreeMap::new();
    for face in database.faces() {
        let path = match &face.source {
            fontdb::Source::File(path) | fontdb::Source::SharedFile(path, _) => path,
            fontdb::Source::Binary(_) => continue,
        };
        let families = files.entry(path.clone()).or_default();
        for name in face
            .families
            .iter()
            .map(|(name, _)| name)
            .chain(std::iter::once(&face.post_script_name))
        {
            if !families.contains(name) {
                families.push(name.clone());
            }
        }
    }
    if files.is_empty() {
        return Err("No readable system fonts were found.".into());
    }
    Ok(files
        .into_iter()
        .enumerate()
        .map(|(id, (path, families))| {
            let file_name = path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            (
                SystemFont {
                    id,
                    file_name,
                    families,
                },
                path,
            )
        })
        .collect())
}

#[tauri::command]
pub async fn scan_system_fonts(
    state: tauri::State<'_, SystemFonts>,
) -> Result<Vec<SystemFont>, String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    return Err("System font scanning is available on desktop only.".into());
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let fonts = tauri::async_runtime::spawn_blocking(discover)
            .await
            .map_err(|error| error.to_string())??;
        let result = fonts.iter().map(|(font, _)| font.clone()).collect();
        *state.0.lock().map_err(|error| error.to_string())? = fonts;
        Ok(result)
    }
}

#[tauri::command]
pub async fn read_system_font(
    id: usize,
    state: tauri::State<'_, SystemFonts>,
) -> Result<tauri::ipc::Response, String> {
    read_font_bytes(id, &state)
        .await
        .map(tauri::ipc::Response::new)
}

/// The webview can only reach files found by the scanner, never an arbitrary supplied source.
fn font_path(id: usize, state: &SystemFonts) -> Result<PathBuf, String> {
    state
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .get(id)
        .map(|(_, path)| path.clone())
        .ok_or_else(|| "Font not found. Scan installed fonts again.".to_string())
}

async fn read_font_bytes(id: usize, state: &SystemFonts) -> Result<Vec<u8>, String> {
    let path = font_path(id, state)?;
    let bytes = tauri::async_runtime::spawn_blocking(move || std::fs::read(path))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| format!("Could not read the installed font: {error}"))?;
    Ok(bytes)
}

/// Writes a collected font, or a zip of them, to the path in the `x-path` header. The body is the
/// file content. Returns false when a font already exists there; zip files are replaced.
#[tauri::command]
pub async fn write_collected_file(request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    let path = request
        .headers()
        .get("x-path")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            percent_encoding::percent_decode_str(value)
                .decode_utf8()
                .ok()
        })
        .map(|value| PathBuf::from(value.as_ref()))
        .ok_or_else(|| "The destination is missing.".to_string())?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("The file content is missing.".into());
    };
    let bytes = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || write_file(&path, &bytes))
        .await
        .map_err(|error| error.to_string())?
}

fn write_file(path: &Path, bytes: &[u8]) -> Result<bool, String> {
    // The webview may only create font files and zip archives, never other kinds of file.
    let extension = path
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase();
    let replace = extension == "zip";
    let valid = match extension.as_str() {
        "zip" => bytes.starts_with(b"PK"),
        "ttf" | "otf" | "ttc" | "otc" => [&[0, 1, 0, 0][..], b"OTTO", b"true", b"ttcf"]
            .iter()
            .any(|magic| bytes.starts_with(magic)),
        _ => false,
    };
    if !path.is_absolute() || !valid {
        return Err("Invalid destination or file content.".into());
    }
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)
            .map_err(|error| format!("Could not create the destination folder: {error}"))?;
    }
    let mut options = std::fs::OpenOptions::new();
    options.write(true);
    if replace {
        options.create(true).truncate(true);
    } else {
        options.create_new(true);
    }
    match options.open(path) {
        Ok(mut file) => file
            .write_all(bytes)
            .map(|()| true)
            .map_err(|error| error.to_string()),
        Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(false),
        Err(error) => Err(error.to_string()),
    }
}

/// Symlinks a scanned font into a folder. Returns false when the name is already taken.
#[tauri::command]
pub async fn link_system_font(
    id: usize,
    folder: String,
    state: tauri::State<'_, SystemFonts>,
) -> Result<bool, String> {
    link_font(id, Path::new(&folder), &state)
}

fn link_font(id: usize, folder: &Path, state: &SystemFonts) -> Result<bool, String> {
    let source = font_path(id, state)?;
    if !folder.is_absolute() {
        return Err("Invalid destination.".into());
    }
    std::fs::create_dir_all(folder)
        .map_err(|error| format!("Could not create the destination folder: {error}"))?;
    let target = folder.join(source.file_name().unwrap_or_default());
    if target.symlink_metadata().is_ok() {
        return Ok(false);
    }
    #[cfg(unix)]
    return std::os::unix::fs::symlink(&source, &target)
        .map(|()| true)
        .map_err(|error| error.to_string());
    #[cfg(not(unix))]
    Err("Symlinks are not available on this platform.".into())
}

#[cfg(all(test, not(any(target_os = "android", target_os = "ios"))))]
#[path = "../../../tests-tauri/unit/commands/fonts.rs"]
mod tests;
