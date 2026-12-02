//! Abre enlaces de GitHub en el navegador del sistema. La webview no puede
//! (un `<a target="_blank">` no sale de ella en Linux), así que lo hace Rust,
//! y solo para URLs de github.com: la webview no puede lanzar cualquier cosa.

use std::io::Write;
use std::process::{Command, Stdio};

const ALLOWED_PREFIX: &str = "https://github.com/";

/// ¿Se puede abrir? Solo `https://github.com/…`, sin espacios, comillas ni
/// caracteres de control que un lanzador pudiera interpretar.
pub fn is_allowed(url: &str) -> bool {
    url.starts_with(ALLOWED_PREFIX)
        && url.len() <= 2048
        && url
            .chars()
            .all(|c| c.is_ascii_graphic() && !matches!(c, '"' | '\'' | '`' | '\\' | '<' | '>'))
}

/// Lanzador del sistema para una URL.
fn launcher(url: &str) -> Command {
    #[cfg(target_os = "macos")]
    let mut command = Command::new("open");
    #[cfg(target_os = "windows")]
    let mut command = Command::new("explorer");
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let mut command = Command::new("xdg-open");
    command
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command
}

/// Abre `url`, o la apunta en `log` (una línea por URL) en lugar de abrirla.
pub fn open(url: &str, log: Option<&std::path::Path>) -> Result<(), String> {
    if !is_allowed(url) {
        return Err(format!("only {ALLOWED_PREFIX} links can be opened"));
    }
    if let Some(path) = log {
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)
            .map_err(|e| e.to_string())?;
        return writeln!(file, "{url}").map_err(|e| e.to_string());
    }
    launcher(url).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// `NEXUS_BROWSER_LOG` hace que los tests e2e apunten las URLs en un fichero en vez de abrir un navegador.
#[tauri::command]
pub fn open_in_browser(url: String) -> Result<(), String> {
    let log = std::env::var_os("NEXUS_BROWSER_LOG").map(std::path::PathBuf::from);
    open(&url, log.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_admite_enlaces_de_github() {
        assert!(is_allowed("https://github.com/acme/api/issues/773"));
        assert!(is_allowed(
            "https://github.com/acme/api/pull/12?tab=checks#x"
        ));
        assert!(!is_allowed("http://github.com/acme/api"));
        assert!(!is_allowed("https://github.com.evil.example/x"));
        assert!(!is_allowed("https://example.com/https://github.com/"));
        assert!(!is_allowed("file:///etc/passwd"));
    }

    #[test]
    fn rechaza_espacios_comillas_y_caracteres_de_control() {
        assert!(!is_allowed("https://github.com/acme api"));
        assert!(!is_allowed("https://github.com/acme\"&calc"));
        assert!(!is_allowed("https://github.com/acme\n"));
        assert!(!is_allowed("https://github.com/acme/ñ"));
    }

    #[test]
    fn con_registro_apunta_la_url_en_vez_de_abrirla() {
        let dir = std::env::temp_dir().join(format!("nexus-browser-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let log = dir.join("opened.txt");
        open("https://github.com/acme/api/issues/1", Some(&log)).unwrap();
        open("https://github.com/acme/api/pull/2", Some(&log)).unwrap();
        assert_eq!(
            std::fs::read_to_string(&log).unwrap(),
            "https://github.com/acme/api/issues/1\nhttps://github.com/acme/api/pull/2\n"
        );
        assert!(open("https://example.com", Some(&log)).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
