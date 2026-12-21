//! How long the system has gone without mouse or keyboard input, to ask what
//! to do with an idle period. Read from the desktop over D-Bus: GNOME (Mutter)
//! or the freedesktop ScreenSaver (KDE and others). If neither answers, the
//! feature is unavailable and the app does not ask.

/// `NEXUS_IDLE_FILE` stands in for the desktop in e2e tests: the file holds
/// the idle milliseconds (no file means 0).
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

/// Idle milliseconds, or `None` if this desktop does not report them.
pub fn idle_ms(override_file: Option<&std::path::Path>) -> Option<u64> {
    match override_file {
        Some(path) => from_file(path),
        None => from_desktop(),
    }
}

#[tauri::command]
pub async fn system_idle_ms() -> Option<u64> {
    let file = std::env::var_os("NEXUS_IDLE_FILE").map(std::path::PathBuf::from);
    // D-Bus blocks: keep it off the webview thread.
    tauri::async_runtime::spawn_blocking(move || idle_ms(file.as_deref()))
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_milliseconds_from_the_file_and_zero_without_one() {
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
