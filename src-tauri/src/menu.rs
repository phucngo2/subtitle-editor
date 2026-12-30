use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter};

/// Emitted when the native Quit item is chosen. The webview then runs the unsaved-changes check.
pub const QUIT_REQUEST_EVENT: &str = "app://quit-requested";
const QUIT_ITEM_ID: &str = "app-quit";

/// Replaces the default menu. Its Quit item would exit at once, so this one routes Quit to the webview.
/// The Quit item has no accelerator, so Cmd+Q / Ctrl+Q reach the webview and use the rebindable hotkey.
pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let quit = MenuItem::with_id(app, QUIT_ITEM_ID, "Quit", true, None::<&str>)?;

    let app_menu = Submenu::with_items(
        app,
        "Subtitle Editor",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    // Keeps the standard shortcuts (copy, paste, undo) working in the webview.
    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;

    let menu = Menu::with_items(app, &[&app_menu, &edit_menu, &window_menu])?;
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id().as_ref() == QUIT_ITEM_ID {
            let _ = app.emit(QUIT_REQUEST_EVENT, ());
        }
    });
    Ok(())
}
