mod about;
mod browser;
mod db;
mod github;
mod hooks;
mod idle;
mod notifications;
mod secrets;
mod tray;
mod updates;

use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::{Manager, WindowEvent};

/// Whether the tray icon is visible. If not, closing the window quits the app.
pub struct TrayAvailable(pub bool);

/// NEXUS_DATA_DIR lets e2e tests use an isolated database per spec.
pub fn data_dir(app: &tauri::AppHandle) -> tauri::Result<std::path::PathBuf> {
    match std::env::var_os("NEXUS_DATA_DIR") {
        Some(dir) => Ok(dir.into()),
        None => app.path().app_data_dir(),
    }
}

/// The page needs it before it can ask for it: its texts are read as it loads.
fn system_locale() -> String {
    let locale = sys_locale::get_locale().unwrap_or_default();
    format!("window.__NEXUS_LOCALE__ = {};", serde_json::json!(locale))
}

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
            let data_dir = data_dir(app.handle())?;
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
            // Built here, and not from the configuration, to keep it from leaving the app.
            let dev_url = app
                .config()
                .build
                .dev_url
                .clone()
                .filter(|_| tauri::is_dev());
            WebviewWindowBuilder::from_config(app.handle(), &app.config().app.windows[0])?
                .initialization_script(system_locale())
                .on_navigation(move |url| {
                    let stays = browser::stays_in_app(url, dev_url.as_ref());
                    if !stays {
                        browser::open_outside(url);
                    }
                    stays
                })
                .on_new_window(|url, _| {
                    browser::open_outside(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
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
            about::about,
            updates::latest_release,
            updates::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
