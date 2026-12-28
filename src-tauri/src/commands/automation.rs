use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use mlua::{Function, HookTriggers, Lua, VmState};
use serde::{Deserialize, Serialize};

/// Shared with the web build (Fengari), so both runtimes expose the same Aegisub API.
const PRELUDE: &str = include_str!("../../../resources/lua/aegisub.lua");

pub(crate) const MACRO_TIMEOUT: Duration = Duration::from_secs(10);
const HOOK_INTERVAL: u32 = 10_000;

#[derive(Serialize)]
pub struct LuaMacroFile {
    name: String,
    code: String,
}

/// Media the macro can read through `__host_media`: waveform peaks, real frame times in ms, and PCM
/// samples uploaded with `set_lua_samples` when `has_samples` is set.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LuaMedia {
    #[serde(default)]
    pub(crate) peaks: Vec<f32>,
    #[serde(default)]
    pub(crate) frame_times: Vec<f64>,
    #[serde(default)]
    pub(crate) has_samples: bool,
    #[serde(skip)]
    pub(crate) samples: Option<Arc<Vec<i16>>>,
}

/// Mono 16-bit PCM uploaded by the UI. It is kept until the next upload so repeated runs skip the copy.
static SAMPLES: Mutex<Option<Arc<Vec<i16>>>> = Mutex::new(None);

/// Receives little-endian 16-bit mono PCM as a raw body, which avoids JSON for large arrays.
#[tauri::command]
pub fn set_lua_samples(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw PCM bytes".to_string());
    };
    let samples: Vec<i16> = bytes
        .chunks_exact(2)
        .map(|pair| i16::from_le_bytes([pair[0], pair[1]]))
        .collect();
    *SAMPLES.lock().expect("samples lock") = Some(Arc::new(samples));
    Ok(())
}

/// Runs one entry (or lists them when `macro_index` is `None`) and returns the JSON result from the prelude.
/// `macro_index` is zero-based. `input` is the JSON the prelude reads through `__host_input`.
#[tauri::command]
pub async fn run_lua_macro(
    code: String,
    macro_index: Option<usize>,
    input: String,
    mut media: LuaMedia,
) -> Result<String, String> {
    if media.has_samples {
        media.samples = SAMPLES.lock().expect("samples lock").clone();
    }
    tauri::async_runtime::spawn_blocking(move || {
        run_macro(&code, macro_index, &input, media, MACRO_TIMEOUT)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn read_lua_folder(path: String) -> Result<Vec<LuaMacroFile>, String> {
    tauri::async_runtime::spawn_blocking(move || read_folder(&path))
        .await
        .map_err(|error| error.to_string())?
}

pub(crate) fn run_macro(
    code: &str,
    macro_index: Option<usize>,
    input: &str,
    media: LuaMedia,
    timeout: Duration,
) -> Result<String, String> {
    let lua = Lua::new();
    let deadline = Instant::now() + timeout;
    lua.set_hook(
        HookTriggers::new().every_nth_instruction(HOOK_INTERVAL),
        move |_lua, _debug| {
            if Instant::now() > deadline {
                Err(mlua::Error::runtime("Macro took too long and was stopped"))
            } else {
                Ok(VmState::Continue)
            }
        },
    )
    .map_err(to_message)?;

    let output = Arc::new(Mutex::new(None::<String>));
    let input_json = input.to_string();
    let sink = Arc::clone(&output);
    let media = Arc::new(media);
    let globals = lua.globals();
    globals
        .set(
            "__host_input",
            lua.create_function(move |_, ()| Ok(input_json.clone()))
                .map_err(to_message)?,
        )
        .map_err(to_message)?;
    globals
        .set(
            "__host_output",
            lua.create_function(move |_, json: String| {
                *sink.lock().expect("output lock") = Some(json);
                Ok(())
            })
            .map_err(to_message)?,
        )
        .map_err(to_message)?;
    globals
        .set(
            "__host_media",
            lua.create_function(move |_, (kind, from, count): (String, usize, usize)| {
                Ok(media_slice(&media, &kind, from, count))
            })
            .map_err(to_message)?,
        )
        .map_err(to_message)?;

    lua.load(PRELUDE)
        .set_name("aegisub.lua")
        .exec()
        .map_err(to_message)?;
    lua.load(code)
        .set_name("macro.lua")
        .exec()
        .map_err(to_message)?;

    let load: Function = globals.get("__load").map_err(to_message)?;
    load.call::<()>(()).map_err(to_message)?;
    let main: Function = globals.get("__main").map_err(to_message)?;
    main.call::<()>(macro_index.map(|index| index + 1))
        .map_err(to_message)?;

    output
        .lock()
        .expect("output lock")
        .take()
        .ok_or_else(|| "Macro did not return a result".to_string())
}

/// Serves `__host_media`: comma-separated values from `from` (zero-based) for up to `count` entries.
fn media_slice(media: &LuaMedia, kind: &str, from: usize, count: usize) -> String {
    match kind {
        "peaks" => join(media.peaks.get(from..).unwrap_or(&[]), count),
        "frames" => join(media.frame_times.get(from..).unwrap_or(&[]), count),
        "samples" => match &media.samples {
            Some(samples) => join(samples.get(from..).unwrap_or(&[]), count),
            None => String::new(),
        },
        _ => String::new(),
    }
}

fn join<T: ToString>(values: &[T], count: usize) -> String {
    values
        .iter()
        .take(count)
        .map(ToString::to_string)
        .collect::<Vec<_>>()
        .join(",")
}

/// Reads the `.lua` files directly inside `path`, sorted by name.
fn read_folder(path: &str) -> Result<Vec<LuaMacroFile>, String> {
    let mut files = Vec::new();
    let entries = std::fs::read_dir(path).map_err(|error| error.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        let file_path = entry.path();
        let is_lua = file_path.extension().is_some_and(|ext| ext == "lua");
        if !file_path.is_file() || !is_lua {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let code = std::fs::read_to_string(&file_path).map_err(|error| error.to_string())?;
        files.push(LuaMacroFile { name, code });
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

fn to_message(error: mlua::Error) -> String {
    error.to_string()
}
