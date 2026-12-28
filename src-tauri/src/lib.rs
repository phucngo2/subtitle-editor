// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
mod commands;
mod config;
mod helpers;
mod utils;

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg(test)]
mod tests;

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .invoke_handler(tauri::generate_handler![
            greet,
            commands::update::fetch_latest_version,
            commands::keyframes::detect_keyframes,
            commands::frames::detect_frame_times,
            commands::ffmpeg::ffmpeg_status,
            commands::ffmpeg::download_ffmpeg,
            commands::export::export_snapshot,
            commands::export::ffmpeg_hwaccels,
            commands::export::extract_audio,
            commands::automation::run_lua_macro,
            commands::automation::set_lua_samples,
            commands::automation::read_lua_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
