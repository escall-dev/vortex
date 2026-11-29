use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::services::positioning::position_island_with_size;
use crate::state::{validate_island_dimensions, IslandState, IslandStatus};

pub const ISLAND_WINDOW_LABEL: &str = "island";
pub const VISIBILITY_CHANGED_EVENT: &str = "island://visibility-changed";
pub const SHORTCUT_TRIGGERED_EVENT: &str = "island://shortcut-triggered";

#[derive(Debug, Clone, Serialize)]
pub struct VisibilityChangedPayload {
    pub visible: bool,
    pub always_on_top: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShortcutTriggeredPayload {
    pub shortcut: String,
}

fn island_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window(ISLAND_WINDOW_LABEL)
        .ok_or_else(|| format!("window '{ISLAND_WINDOW_LABEL}' not found"))
}

fn active_dimensions(app: &AppHandle) -> (f64, f64, f64) {
    let state = app.state::<IslandState>();
    let (w, h) = state
        .runtime
        .lock()
        .map(|r| (r.active_width, r.active_height))
        .unwrap_or((state.config.width, state.config.height));
    (w, h, state.config.top_offset)
}

fn update_and_emit(app: &AppHandle, visible: bool, always_on_top: bool) -> Result<(), String> {
    let state = app.state::<IslandState>();
    {
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        runtime.visible = visible;
        runtime.always_on_top = always_on_top;
    }

    let _ = app.emit(
        VISIBILITY_CHANGED_EVENT,
        VisibilityChangedPayload {
            visible,
            always_on_top,
        },
    );

    Ok(())
}

pub fn show(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;
    let (width, height, top_offset) = active_dimensions(app);

    position_island_with_size(&window, width, height, top_offset)?;
    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to enforce always-on-top: {e}"))?;
    window
        .show()
        .map_err(|e| format!("failed to show island window: {e}"))?;

    update_and_emit(app, true, true)
}

pub fn hide(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;
    window
        .hide()
        .map_err(|e| format!("failed to hide island window: {e}"))?;

    let always_on_top = {
        let state = app.state::<IslandState>();
        state.runtime.lock().map(|r| r.always_on_top).unwrap_or(true)
    };

    update_and_emit(app, false, always_on_top)
}

pub fn toggle(app: &AppHandle) -> Result<bool, String> {
    if is_visible(app)? {
        hide(app)?;
        Ok(false)
    } else {
        show(app)?;
        Ok(true)
    }
}

pub fn is_visible(app: &AppHandle) -> Result<bool, String> {
    let window = island_window(app)?;
    let visible = window
        .is_visible()
        .map_err(|e| format!("failed to query window visibility: {e}"))?;
    Ok(visible)
}

pub fn recenter(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;
    let (width, height, top_offset) = active_dimensions(app);

    position_island_with_size(&window, width, height, top_offset)?;
    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to maintain always-on-top: {e}"))?;

    Ok(())
}

pub fn resize(app: &AppHandle, width: f64, height: f64) -> Result<IslandStatus, String> {
    let (valid_w, valid_h) = validate_island_dimensions(width, height)?;
    let window = island_window(app)?;
    let state = app.state::<IslandState>();
    let top_offset = state.config.top_offset;

    position_island_with_size(&window, valid_w, valid_h, top_offset)?;
    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to maintain always-on-top after resize: {e}"))?;

    let mut runtime = state
        .runtime
        .lock()
        .map_err(|_| "failed to lock island state".to_string())?;
    runtime.active_width = valid_w;
    runtime.active_height = valid_h;

    Ok(IslandStatus {
        visible: runtime.visible,
        always_on_top: runtime.always_on_top,
        width: runtime.active_width,
        height: runtime.active_height,
        top_offset,
    })
}

pub fn open_and_focus(app: &AppHandle) -> Result<(), String> {
    show(app)?;
    let window = island_window(app)?;
    window
        .set_focus()
        .map_err(|e| format!("failed to focus island window: {e}"))?;
    Ok(())
}

pub fn emit_shortcut_triggered(app: &AppHandle, shortcut: &str) {
    let _ = app.emit(
        SHORTCUT_TRIGGERED_EVENT,
        ShortcutTriggeredPayload {
            shortcut: shortcut.to_string(),
        },
    );
}

pub fn get_status(app: &AppHandle) -> Result<IslandStatus, String> {
    let visible = is_visible(app)?;
    let state = app.state::<IslandState>();
    let mut runtime = state
        .runtime
        .lock()
        .map_err(|_| "failed to lock island state".to_string())?;
    runtime.visible = visible;

    Ok(IslandStatus {
        visible: runtime.visible,
        always_on_top: runtime.always_on_top,
        width: runtime.active_width,
        height: runtime.active_height,
        top_offset: state.config.top_offset,
    })
}
