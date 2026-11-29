use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::services::ai_usage;
use crate::services::audio;
use crate::services::positioning::{position_island_at, position_island_with_size};
use crate::services::system_monitor;
use crate::state::{
    validate_island_dimensions, DockMode, IslandState, IslandStatus, BUMP_HEIGHT, BUMP_WIDTH,
    NOTCH_TOP_OFFSET,
};

pub const ISLAND_WINDOW_LABEL: &str = "island";
pub const VISIBILITY_CHANGED_EVENT: &str = "island://visibility-changed";
pub const SHORTCUT_TRIGGERED_EVENT: &str = "island://shortcut-triggered";
pub const OPEN_SETTINGS_EVENT: &str = "island://open-settings";

#[derive(Debug, Clone, Serialize)]
pub struct VisibilityChangedPayload {
    pub visible: bool,
    pub always_on_top: bool,
    pub dock_mode: DockMode,
    pub manually_closed: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShortcutTriggeredPayload {
    pub shortcut: String,
}

fn island_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window(ISLAND_WINDOW_LABEL)
        .ok_or_else(|| format!("window '{ISLAND_WINDOW_LABEL}' not found"))
}

fn position_notch(
    window: &WebviewWindow,
    width: f64,
    height: f64,
    notch_center_x: Option<f64>,
) -> Result<(), String> {
    if let Some(center_x) = notch_center_x {
        let left_x = center_x - (width / 2.0);
        position_island_at(window, width, height, left_x, NOTCH_TOP_OFFSET)
    } else {
        position_island_with_size(window, width, height, NOTCH_TOP_OFFSET)
    }
}

fn position_floating(
    window: &WebviewWindow,
    width: f64,
    height: f64,
    floating_center_x: Option<f64>,
    floating_y: Option<f64>,
    notch_center_x: Option<f64>,
) -> Result<(), String> {
    if let (Some(center_x), Some(y)) = (floating_center_x, floating_y) {
        let left_x = center_x - (width / 2.0);
        position_island_at(window, width, height, left_x, y)
    } else {
        position_notch(window, width, height, notch_center_x)
    }
}

fn snapshot_status(app: &AppHandle) -> Result<IslandStatus, String> {
    let state = app.state::<IslandState>();
    let runtime = state
        .runtime
        .lock()
        .map_err(|_| "failed to lock island state".to_string())?;
    let x = match runtime.dock_mode {
        DockMode::Floating => runtime
            .floating_center_x
            .map(|cx| cx - (runtime.active_width / 2.0)),
        DockMode::Notch => runtime
            .notch_center_x
            .map(|cx| cx - (runtime.active_width / 2.0)),
        DockMode::Bump => runtime.notch_center_x.map(|cx| cx - (BUMP_WIDTH / 2.0)),
    };
    let y = match runtime.dock_mode {
        DockMode::Floating => runtime.floating_y,
        DockMode::Notch | DockMode::Bump => Some(NOTCH_TOP_OFFSET),
    };
    Ok(IslandStatus {
        visible: runtime.visible,
        always_on_top: runtime.always_on_top,
        dock_mode: runtime.dock_mode,
        manually_closed: runtime.manually_closed,
        width: runtime.active_width,
        height: runtime.active_height,
        top_offset: state.config.top_offset,
        x,
        y,
    })
}

fn emit_visibility(
    app: &AppHandle,
    visible: bool,
    always_on_top: bool,
    dock_mode: DockMode,
    manually_closed: bool,
) {
    let is_active = visible && dock_mode != DockMode::Bump;
    system_monitor::notify_visibility_change(app, is_active);
    ai_usage::notify_visibility_change(app, is_active);
    audio::notify_visibility_change(app, is_active);
    let _ = app.emit(
        VISIBILITY_CHANGED_EVENT,
        VisibilityChangedPayload {
            visible,
            always_on_top,
            dock_mode,
            manually_closed,
        },
    );
}

pub fn show(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;
    let (width, height, dock_mode, notch_cx, float_cx, fy) = {
        let state = app.state::<IslandState>();
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        if runtime.dock_mode == DockMode::Bump {
            runtime.dock_mode = DockMode::Notch;
            runtime.floating_center_x = None;
            runtime.floating_y = None;
        }
        runtime.visible = true;
        runtime.manually_closed = false;
        runtime.always_on_top = true;
        (
            runtime.active_width,
            runtime.active_height,
            runtime.dock_mode,
            runtime.notch_center_x,
            runtime.floating_center_x,
            runtime.floating_y,
        )
    };

    if dock_mode == DockMode::Floating {
        position_floating(&window, width, height, float_cx, fy, notch_cx)?;
    } else {
        position_notch(&window, width, height, notch_cx)?;
    }

    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to enforce always-on-top: {e}"))?;
    window
        .show()
        .map_err(|e| format!("failed to show island window: {e}"))?;

    emit_visibility(app, true, true, dock_mode, false);
    Ok(())
}

/// Shrinks the island into a 120x8 BUMP pill flush at y = 0 (aligned with notch_center_x if moved).
pub fn hide(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;

    let (always_on_top, notch_cx) = {
        let state = app.state::<IslandState>();
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        runtime.visible = false;
        runtime.manually_closed = false;
        runtime.dock_mode = DockMode::Bump;
        runtime.floating_center_x = None;
        runtime.floating_y = None;
        (runtime.always_on_top, runtime.notch_center_x)
    };

    position_notch(&window, BUMP_WIDTH, BUMP_HEIGHT, notch_cx)?;
    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to enforce always-on-top on bump: {e}"))?;
    window
        .show()
        .map_err(|e| format!("failed to show bump window: {e}"))?;

    emit_visibility(app, false, always_on_top, DockMode::Bump, false);
    Ok(())
}

/// Completely hides the island window to the system tray without leaving a top-edge BUMP pill.
pub fn close_to_tray(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;

    let (always_on_top, dock_mode) = {
        let state = app.state::<IslandState>();
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        runtime.visible = false;
        runtime.manually_closed = true;
        if runtime.dock_mode == DockMode::Bump {
            runtime.dock_mode = DockMode::Notch;
        }
        (runtime.always_on_top, runtime.dock_mode)
    };

    window
        .hide()
        .map_err(|e| format!("failed to hide island window to tray: {e}"))?;

    emit_visibility(app, false, always_on_top, dock_mode, true);
    Ok(())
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
    let state = app.state::<IslandState>();
    let runtime = state
        .runtime
        .lock()
        .map_err(|_| "failed to lock island state".to_string())?;
    Ok(runtime.visible && runtime.dock_mode != DockMode::Bump)
}

pub fn recenter(app: &AppHandle) -> Result<(), String> {
    let window = island_window(app)?;
    let (width, height, dock_mode, notch_cx, float_cx, fy) = {
        let state = app.state::<IslandState>();
        let runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        (
            runtime.active_width,
            runtime.active_height,
            runtime.dock_mode,
            runtime.notch_center_x,
            runtime.floating_center_x,
            runtime.floating_y,
        )
    };

    match dock_mode {
        DockMode::Bump => position_notch(&window, BUMP_WIDTH, BUMP_HEIGHT, notch_cx)?,
        DockMode::Floating => position_floating(&window, width, height, float_cx, fy, notch_cx)?,
        DockMode::Notch => position_notch(&window, width, height, notch_cx)?,
    }

    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to maintain always-on-top: {e}"))?;
    Ok(())
}

pub fn resize(app: &AppHandle, width: f64, height: f64) -> Result<IslandStatus, String> {
    let (valid_w, valid_h) = validate_island_dimensions(width, height)?;
    let window = island_window(app)?;

    let (dock_mode, notch_cx, float_cx, fy) = {
        let state = app.state::<IslandState>();
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        runtime.active_width = valid_w;
        runtime.active_height = valid_h;
        (
            runtime.dock_mode,
            runtime.notch_center_x,
            runtime.floating_center_x,
            runtime.floating_y,
        )
    };

    if dock_mode == DockMode::Floating {
        position_floating(&window, valid_w, valid_h, float_cx, fy, notch_cx)?;
    } else {
        position_notch(&window, valid_w, valid_h, notch_cx)?;
    }

    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to maintain always-on-top after resize: {e}"))?;

    snapshot_status(app)
}

pub fn move_island(app: &AppHandle, x: f64, y: f64) -> Result<IslandStatus, String> {
    if !x.is_finite() || !y.is_finite() {
        return Err("island coordinates must be finite".to_string());
    }
    let window = island_window(app)?;
    let (width, height) = {
        let state = app.state::<IslandState>();
        let mut runtime = state
            .runtime
            .lock()
            .map_err(|_| "failed to lock island state".to_string())?;
        runtime.dock_mode = DockMode::Floating;
        runtime.visible = true;
        runtime.manually_closed = false;
        runtime.floating_center_x = Some(x + (runtime.active_width / 2.0));
        runtime.floating_y = Some(y);
        (runtime.active_width, runtime.active_height)
    };

    position_island_at(&window, width, height, x, y)?;
    window
        .set_always_on_top(true)
        .map_err(|e| format!("failed to maintain always-on-top after move: {e}"))?;

    snapshot_status(app)
}

pub fn set_dock_mode(
    app: &AppHandle,
    mode: DockMode,
    x: Option<f64>,
    y: Option<f64>,
) -> Result<IslandStatus, String> {
    match mode {
        DockMode::Bump => {
            hide(app)?;
            snapshot_status(app)
        }
        DockMode::Notch => {
            let window = island_window(app)?;
            let (width, height, notch_cx) = {
                let state = app.state::<IslandState>();
                let mut runtime = state
                    .runtime
                    .lock()
                    .map_err(|_| "failed to lock island state".to_string())?;
                runtime.dock_mode = DockMode::Notch;
                runtime.visible = true;
                runtime.manually_closed = false;
                runtime.floating_center_x = None;
                runtime.floating_y = None;
                if let Some(left_x) = x {
                    if left_x.is_finite() {
                        runtime.notch_center_x = Some(left_x + (runtime.active_width / 2.0));
                    }
                }
                (runtime.active_width, runtime.active_height, runtime.notch_center_x)
            };
            position_notch(&window, width, height, notch_cx)?;
            window
                .set_always_on_top(true)
                .map_err(|e| format!("failed to maintain always-on-top in notch mode: {e}"))?;
            window
                .show()
                .map_err(|e| format!("failed to show notch window: {e}"))?;
            snapshot_status(app)
        }
        DockMode::Floating => {
            let target_x = x.unwrap_or(836.0);
            let target_y = y.unwrap_or(40.0);
            move_island(app, target_x, target_y)
        }
    }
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

pub fn emit_open_settings(app: &AppHandle) {
    let _ = app.emit(OPEN_SETTINGS_EVENT, ());
}

pub fn get_status(app: &AppHandle) -> Result<IslandStatus, String> {
    snapshot_status(app)
}
