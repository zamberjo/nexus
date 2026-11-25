mod db;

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
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let path = data_dir.join("nexus.db");
            let database = db::Db::open(&path)
                .map_err(|e| format!("cannot open {}: {e:?}", path.display()))?;
            log::info!("database ready at {}", path.display());
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![db::db_select, db::db_transaction])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
