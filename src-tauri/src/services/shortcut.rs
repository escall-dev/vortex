use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::services::window_manager;

pub const DEFAULT_TOGGLE_SHORTCUT_LABEL: &str = "Ctrl+Shift+V";

pub fn init_global_shortcut(app: &AppHandle) {
    let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyV);

    if let Err(err) = app.global_shortcut().on_shortcut(shortcut, |app_handle, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            // Notify the frontend interaction engine so state machine transitions remain centralized.
            window_manager::emit_shortcut_triggered(app_handle, DEFAULT_TOGGLE_SHORTCUT_LABEL);
        }
    }) {
        eprintln!(
            "VORTEX warning: could not register global shortcut {DEFAULT_TOGGLE_SHORTCUT_LABEL}: {err}"
        );
    }
}
