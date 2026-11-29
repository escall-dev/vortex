use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::AppHandle;

use crate::services::window_manager;

const TRAY_ID: &str = "vortex-tray";
const MENU_OPEN: &str = "tray_open";
const MENU_SETTINGS: &str = "tray_settings";
const MENU_SHOW: &str = "tray_show";
const MENU_HIDE: &str = "tray_hide";
const MENU_EXIT: &str = "tray_exit";

pub fn init_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, MENU_OPEN, "Open VORTEX", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, MENU_SETTINGS, "Open Settings", true, None::<&str>)?;
    let show_item = MenuItem::with_id(app, MENU_SHOW, "Show Island", true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, MENU_HIDE, "Hide Island", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let exit_item = MenuItem::with_id(app, MENU_EXIT, "Exit VORTEX", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &settings_item,
            &show_item,
            &hide_item,
            &separator,
            &exit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip("VORTEX Dynamic Island")
        .show_menu_on_left_click(false)
        .on_menu_event(|app_handle, event| match event.id().as_ref() {
            MENU_OPEN => {
                let _ = window_manager::open_and_focus(app_handle);
            }
            MENU_SETTINGS => {
                let _ = window_manager::open_and_focus(app_handle);
                window_manager::emit_open_settings(app_handle);
            }
            MENU_SHOW => {
                let _ = window_manager::show(app_handle);
            }
            MENU_HIDE => {
                let _ = window_manager::close_to_tray(app_handle);
            }
            MENU_EXIT => {
                app_handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = window_manager::toggle(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}
