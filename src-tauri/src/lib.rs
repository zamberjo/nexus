mod browser;
mod db;
mod github;
mod hooks;
mod idle;
mod notifications;
mod secrets;
mod tray;
mod updates;

use tauri::{Manager, WindowEvent};

/// Whether the tray icon is visible. If not, closing the window quits the app.
pub struct TrayAvailable(pub bool);

#[tauri::command]
fn tray_available(state: tauri::State<TrayAvailable>) -> bool {
    state.0
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            // NEXUS_DATA_DIR lets e2e tests use an isolated database per spec.
            let data_dir = match std::env::var_os("NEXUS_DATA_DIR") {
                Some(dir) => std::path::PathBuf::from(dir),
                None => app.path().app_data_dir()?,
            };
            std::fs::create_dir_all(&data_dir)?;
            let path = data_dir.join("nexus.db");
            let database = db::Db::open(&path)
                .map_err(|e| format!("cannot open {}: {e:?}", path.display()))?;
            log::info!("database ready at {}", path.display());
            app.manage(database);
            // Without a tray (e.g. GNOME without the AppIndicator extension) the app works the same, just without an icon.
            let shown = tray::available()
                && tray::setup(app.handle())
                    .map_err(|e| log::warn!("no tray icon: {e}"))
                    .is_ok();
            app.manage(TrayAvailable(shown));
            Ok(())
        })
        .on_window_event(|window, event| {
            // With a tray icon, closing the window hides it: the timer keeps running and the app quits from the menu.
            if let WindowEvent::CloseRequested { api, .. } = event
                && window.state::<TrayAvailable>().0
            {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            db::db_select,
            db::db_transaction,
            secrets::secrets_set_github_token,
            secrets::secrets_clear_github_token,
            secrets::secrets_has_github_token,
            github::github_graphql,
            github::github_rest,
            browser::open_in_browser,
            tray_available,
            tray::tray_update,
            tray::tray_snapshot,
            tray::tray_activate,
            tray::quit_app,
            idle::system_idle_ms,
            notifications::notify,
            hooks::hooks_status,
            hooks::run_hook,
            updates::app_build,
            updates::latest_release,
            updates::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
