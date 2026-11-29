use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::services::window_manager;

pub const DEFAULT_TOGGLE_SHORTCUT_LABEL: &str = "Ctrl+Shift+V";

pub const ALLOWED_SHORTCUT_PRESETS: &[&str] = &[
    "Ctrl+Shift+V",
    "Ctrl+Shift+Space",
    "Ctrl+Alt+V",
    "Alt+Shift+V",
];

static REGISTERED_SHORTCUT: Mutex<Option<(Shortcut, String)>> = Mutex::new(None);

/// Validates and parses an allowed global shortcut preset label into a `Shortcut`.
pub fn parse_shortcut_preset(label: &str) -> Result<(Shortcut, &'static str), String> {
    match label.trim() {
        "Ctrl+Shift+V" => Ok((
            Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyV),
            "Ctrl+Shift+V",
        )),
        "Ctrl+Shift+Space" => Ok((
            Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space),
            "Ctrl+Shift+Space",
        )),
        "Ctrl+Alt+V" => Ok((
            Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyV),
            "Ctrl+Alt+V",
        )),
        "Alt+Shift+V" => Ok((
            Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyV),
            "Alt+Shift+V",
        )),
        other => Err(format!("unsupported global shortcut preset: '{other}'")),
    }
}

fn bind_shortcut(app: &AppHandle, shortcut: Shortcut, canonical: &'static str) -> Result<(), String> {
    app.global_shortcut()
        .on_shortcut(shortcut, move |app_handle, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                window_manager::emit_shortcut_triggered(app_handle, canonical);
            }
        })
        .map_err(|e| format!("failed to register global shortcut {canonical}: {e}"))
}

pub fn init_global_shortcut(app: &AppHandle) {
    if let Err(err) = register_global_shortcut(app, DEFAULT_TOGGLE_SHORTCUT_LABEL) {
        eprintln!("VORTEX warning: {err}");
    }
}

/// Registers a validated global shortcut preset, unregistering any previous one and
/// rolling back cleanly if the new shortcut fails to register.
pub fn register_global_shortcut(app: &AppHandle, label: &str) -> Result<String, String> {
    let (new_shortcut, canonical) = parse_shortcut_preset(label)?;

    let mut guard = REGISTERED_SHORTCUT
        .lock()
        .map_err(|_| "failed to lock global shortcut state".to_string())?;

    if let Some((_, existing_label)) = guard.as_ref() {
        if existing_label == canonical {
            return Ok(canonical.to_string());
        }
    }

    let previous = guard.take();
    if let Some((prev_shortcut, _)) = previous {
        let _ = app.global_shortcut().unregister(prev_shortcut);
    }

    match bind_shortcut(app, new_shortcut, canonical) {
        Ok(()) => {
            *guard = Some((new_shortcut, canonical.to_string()));
            Ok(canonical.to_string())
        }
        Err(err) => {
            // Roll back to the previous shortcut if registration failed
            if let Some((prev_shortcut, prev_label)) = previous {
                if let Ok((_, prev_canon)) = parse_shortcut_preset(&prev_label) {
                    if bind_shortcut(app, prev_shortcut, prev_canon).is_ok() {
                        *guard = Some((prev_shortcut, prev_label));
                    }
                }
            }
            Err(err)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_allowed_shortcut_presets_and_rejects_invalid_ones() {
        for preset in ALLOWED_SHORTCUT_PRESETS {
            let parsed = parse_shortcut_preset(preset);
            assert!(parsed.is_ok(), "expected preset {preset} to parse");
            assert_eq!(parsed.unwrap().1, *preset);
        }

        assert!(parse_shortcut_preset("Alt+F4").is_err());
        assert!(parse_shortcut_preset("Ctrl+C").is_err());
        assert!(parse_shortcut_preset("").is_err());
    }
}
