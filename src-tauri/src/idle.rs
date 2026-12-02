//! Tiempo que lleva el sistema sin ratón ni teclado, para preguntar qué hacer
//! con un rato de inactividad. Se lee del escritorio por D-Bus: GNOME (Mutter)
//! o el ScreenSaver de freedesktop (KDE y otros). Si ninguno responde, la
//! función no está disponible y la app no pregunta.

/// `NEXUS_IDLE_FILE` sustituye al escritorio en los tests e2e: el fichero
/// tiene los milisegundos de inactividad (sin fichero, 0).
fn from_file(path: &std::path::Path) -> Option<u64> {
    match std::fs::read_to_string(path) {
        Ok(text) => text.trim().parse().ok(),
        Err(_) => Some(0),
    }
}

#[cfg(target_os = "linux")]
fn from_desktop() -> Option<u64> {
    use dbus::blocking::Connection;
    use std::time::Duration;

    let connection = Connection::new_session().ok()?;
    let timeout = Duration::from_millis(500);
    let mutter = connection.with_proxy(
        "org.gnome.Mutter.IdleMonitor",
        "/org/gnome/Mutter/IdleMonitor/Core",
        timeout,
    );
    if let Ok((ms,)) =
        mutter.method_call::<(u64,), _, _, _>("org.gnome.Mutter.IdleMonitor", "GetIdletime", ())
    {
        return Some(ms);
    }
    let screensaver = connection.with_proxy(
        "org.freedesktop.ScreenSaver",
        "/org/freedesktop/ScreenSaver",
        timeout,
    );
    screensaver
        .method_call::<(u32,), _, _, _>("org.freedesktop.ScreenSaver", "GetSessionIdleTime", ())
        .ok()
        .map(|(ms,)| u64::from(ms))
}

#[cfg(not(target_os = "linux"))]
fn from_desktop() -> Option<u64> {
    None
}

/// Milisegundos sin actividad, o `None` si este escritorio no lo dice.
pub fn idle_ms(override_file: Option<&std::path::Path>) -> Option<u64> {
    match override_file {
        Some(path) => from_file(path),
        None => from_desktop(),
    }
}

#[tauri::command]
pub async fn system_idle_ms() -> Option<u64> {
    let file = std::env::var_os("NEXUS_IDLE_FILE").map(std::path::PathBuf::from);
    // D-Bus es bloqueante: fuera del hilo de la webview.
    tauri::async_runtime::spawn_blocking(move || idle_ms(file.as_deref()))
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn con_fichero_lee_los_milisegundos_y_sin_fichero_es_cero() {
        let dir = std::env::temp_dir().join(format!("nexus-idle-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("idle");
        assert_eq!(idle_ms(Some(&file)), Some(0));
        std::fs::write(&file, "900000\n").unwrap();
        assert_eq!(idle_ms(Some(&file)), Some(900_000));
        std::fs::write(&file, "nada").unwrap();
        assert_eq!(idle_ms(Some(&file)), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
