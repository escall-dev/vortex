pub mod commands;
pub mod services;
pub mod state;

use tauri::{Manager, RunEvent, WindowEvent};

use crate::services::ai_usage::{self, AiUsageMonitorState};
use crate::services::audio::{self, AudioMonitorState};
use crate::services::clipboard::{self, ClipboardMonitorState};
use crate::services::media::{self, MediaMonitorState};
use crate::services::notifications::{self, NotificationCenterState};
use crate::services::settings::{self, SettingsState};
use crate::services::system_monitor::{self, SystemMonitorState};
use crate::services::{tray, window_manager};
use crate::state::IslandState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = window_manager::open_and_focus(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(IslandState::default())
        .manage(SystemMonitorState::default())
        .manage(MediaMonitorState::default())
        .manage(NotificationCenterState::default())
        .manage(AudioMonitorState::default())
        .manage(AiUsageMonitorState::default())
        .manage(ClipboardMonitorState::default())
        .manage(SettingsState::default())
        .invoke_handler(tauri::generate_handler![
            commands::window::show_island,
            commands::window::hide_island,
            commands::window::close_island,
            commands::window::toggle_island,
            commands::window::get_island_visibility,
            commands::window::recenter_island,
            commands::window::resize_island,
            commands::window::move_island,
            commands::window::set_dock_mode,
            commands::window::get_island_status,
            commands::ai_usage::get_ai_usage_snapshot,
            commands::clipboard::get_clipboard_history,
            commands::clipboard::copy_clipboard_item,
            commands::clipboard::toggle_pin_clipboard_item,
            commands::clipboard::delete_clipboard_item,
            commands::clipboard::clear_clipboard_history,
            commands::audio::get_audio_snapshot,
            commands::audio::set_master_volume,
            commands::audio::set_master_mute,
            commands::audio::set_mic_mute,
            commands::audio::set_app_volume,
            commands::audio::set_app_mute,
            commands::quick_actions::get_brightness_snapshot,
            commands::quick_actions::set_display_brightness,
            commands::quick_actions::open_windows_settings,
            commands::media::get_media_snapshot,
            commands::media::get_media_session,
            commands::media::media_play_pause,
            commands::media::media_next_track,
            commands::media::media_next,
            commands::media::media_previous_track,
            commands::media::media_previous,
            commands::media::media_seek,
            commands::notifications::get_notification_status,
            commands::notifications::get_notifications,
            commands::notifications::dismiss_notification,
            commands::notifications::clear_notifications,
            commands::notifications::push_notification,
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::settings::reset_settings,
            commands::system::get_system_snapshot,
            commands::system::set_telemetry_polling_config,
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            tray::init_tray(&handle)?;
            settings::init_settings(&handle);

            if let Some(island_window) = app.get_webview_window(window_manager::ISLAND_WINDOW_LABEL) {
                let event_handle = handle.clone();
                island_window.on_window_event(move |event| match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        // Keep the app alive in the system tray instead of terminating on close.
                        api.prevent_close();
                        let _ = window_manager::close_to_tray(&event_handle);
                    }
                    WindowEvent::ScaleFactorChanged { .. } => {
                        let _ = window_manager::recenter(&event_handle);
                    }
                    _ => {}
                });
            }

            window_manager::show(&handle).map_err(std::io::Error::other)?;
            system_monitor::start_monitor(&handle);
            media::start_media_monitor(&handle);
            notifications::start_notification_monitor(&handle);
            audio::start_audio_monitor(&handle);
            ai_usage::start_ai_usage_monitor(&handle);
            clipboard::start_clipboard_monitor(&handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building VORTEX Dynamic Island");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            clipboard::shutdown_clipboard_monitor(app_handle);
            ai_usage::shutdown_ai_usage_monitor(app_handle);
            audio::shutdown_audio_monitor(app_handle);
            notifications::shutdown_notification_monitor(app_handle);
            media::shutdown_media_monitor(app_handle);
            system_monitor::shutdown_monitor(app_handle);
        }
    });
}
