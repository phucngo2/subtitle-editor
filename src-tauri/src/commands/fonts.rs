use serde::Serialize;
use std::{collections::BTreeMap, path::PathBuf, sync::Mutex};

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

async fn read_font_bytes(id: usize, state: &SystemFonts) -> Result<Vec<u8>, String> {
    // The webview can only read files found by the scanner, never an arbitrary supplied path.
    let path = state
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .get(id)
        .map(|(_, path)| path.clone())
        .ok_or_else(|| "Font not found. Scan installed fonts again.".to_string())?;
    let bytes = tauri::async_runtime::spawn_blocking(move || std::fs::read(path))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| format!("Could not read the installed font: {error}"))?;
    Ok(bytes)
}

#[cfg(all(test, not(any(target_os = "android", target_os = "ios"))))]
#[path = "../../../tests-tauri/unit/commands/fonts.rs"]
mod tests;
