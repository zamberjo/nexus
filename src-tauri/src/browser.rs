//! Opens web links in the system browser. The webview cannot (an
//! `<a target="_blank">` does not leave it on Linux), so Rust does it, and only
//! for http(s) URLs: the webview must not be able to launch arbitrary things.

use std::io::Write;
use std::process::{Command, Stdio};

use tauri::Url;

/// Only `http(s)://…`, with no spaces, quotes or control characters that a
/// launcher could interpret.
pub fn is_allowed(url: &str) -> bool {
    url.len() <= 2048
        && url
            .chars()
            .all(|c| c.is_ascii_graphic() && !matches!(c, '"' | '\'' | '`' | '\\' | '<' | '>'))
        && Url::parse(url)
            .is_ok_and(|u| matches!(u.scheme(), "http" | "https") && u.host_str().is_some())
}

/// Whether the window may go to `url`. Only the app itself lives in it: any
/// other site would be left with no way back, next to the app's commands.
pub fn stays_in_app(url: &Url, dev_url: Option<&Url>) -> bool {
    url.scheme() == "tauri"
        || url.scheme() == "about"
        || url.host_str() == Some("tauri.localhost")
        || dev_url.is_some_and(|dev| dev.origin() == url.origin())
}

/// For links followed in ways the page doesn't see, like the webview's own «Open link» menu.
pub fn open_outside(url: &Url) {
    if let Err(e) = open_in_browser(url.to_string()) {
        log::warn!("link not opened: {e}");
    }
}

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

/// Opens `url`, or appends it to `log` (one line per URL) instead of opening it.
pub fn open(url: &str, log: Option<&std::path::Path>) -> Result<(), String> {
    if !is_allowed(url) {
        return Err("only http(s) links can be opened".into());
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

/// `NEXUS_BROWSER_LOG` makes e2e tests write URLs to a file instead of opening a browser.
#[tauri::command]
pub fn open_in_browser(url: String) -> Result<(), String> {
    let log = std::env::var_os("NEXUS_BROWSER_LOG").map(std::path::PathBuf::from);
    open(&url, log.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_allows_web_links() {
        assert!(is_allowed(
            "https://github.com/acme/api/pull/12?tab=checks#x"
        ));
        assert!(is_allowed("http://docs.example.com/guide"));
        assert!(!is_allowed("file:///etc/passwd"));
        assert!(!is_allowed("javascript:alert(1)"));
        assert!(!is_allowed("vscode://file/x"));
        assert!(!is_allowed("--help"));
        assert!(!is_allowed("https://"));
    }

    #[test]
    fn only_the_app_stays_in_the_window() {
        let url = |s: &str| Url::parse(s).unwrap();
        let dev = url("http://localhost:5173");
        assert!(stays_in_app(&url("tauri://localhost/inbox"), None));
        assert!(stays_in_app(&url("http://tauri.localhost/"), None));
        assert!(stays_in_app(&url("http://localhost:5173/week"), Some(&dev)));
        assert!(!stays_in_app(&url("http://localhost:5173/week"), None));
        assert!(!stays_in_app(&url("http://localhost:3000/"), Some(&dev)));
        assert!(!stays_in_app(&url("https://github.com/acme/api"), None));
    }

    #[test]
    fn rejects_spaces_quotes_and_control_characters() {
        assert!(!is_allowed("https://github.com/acme api"));
        assert!(!is_allowed("https://github.com/acme\"&calc"));
        assert!(!is_allowed("https://github.com/acme\n"));
        assert!(!is_allowed("https://github.com/acme/ñ"));
    }

    #[test]
    fn with_a_log_writes_the_url_instead_of_opening_it() {
        let dir = std::env::temp_dir().join(format!("nexus-browser-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let log = dir.join("opened.txt");
        open("https://github.com/acme/api/issues/1", Some(&log)).unwrap();
        open("https://github.com/acme/api/pull/2", Some(&log)).unwrap();
        assert_eq!(
            std::fs::read_to_string(&log).unwrap(),
            "https://github.com/acme/api/issues/1\nhttps://github.com/acme/api/pull/2\n"
        );
        assert!(open("file:///etc/passwd", Some(&log)).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
