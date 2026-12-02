mod browser;
mod db;
mod github;
mod idle;
mod secrets;

use tauri::Manager;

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
            // NEXUS_DATA_DIR permite a los tests e2e usar una base de datos aislada por spec.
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
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::db_select,
            db::db_transaction,
            secrets::secrets_set_github_token,
            secrets::secrets_clear_github_token,
            secrets::secrets_has_github_token,
            github::github_graphql,
            browser::open_in_browser,
            idle::system_idle_ms
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
