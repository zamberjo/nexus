//! Desktop notifications. The webview decides what to say; clicking one (where
//! the desktop reports it, as on Linux) brings the window back where it says.

use std::io::Write;
use std::path::Path;

use tauri::AppHandle;

use crate::tray;

fn append(log: &Path, title: &str, body: &str) -> Result<(), String> {
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(log)
        .and_then(|mut file| writeln!(file, "{}", serde_json::json!([title, body])))
        .map_err(|e| e.to_string())
}

/// The D-Bus connection can't change thread, so the one that shows the
/// notification also waits for the click.
#[cfg(target_os = "linux")]
fn show(app: AppHandle, title: &str, body: &str, onclick: String) -> Result<(), String> {
    let mut notification = notify_rust::Notification::new();
    notification
        .appname("Nexus")
        .icon("nexus")
        .summary(title)
        .body(&escape(body))
        // A "default" action is what a click on the notification itself triggers.
        .action("default", "");
    let (sent, result) = std::sync::mpsc::channel();
    std::thread::spawn(move || match notification.show() {
        Ok(shown) => {
            let _ = sent.send(Ok(()));
            shown.wait_for_action(|action| {
                if action == "default" {
                    tray::handle(&app, &onclick);
                }
            });
        }
        Err(e) => {
            let _ = sent.send(Err(e.to_string()));
        }
    });
    result.recv().map_err(|e| e.to_string())?
}

#[cfg(not(target_os = "linux"))]
fn show(_app: AppHandle, title: &str, body: &str, _onclick: String) -> Result<(), String> {
    notify_rust::Notification::new()
        .appname("Nexus")
        .summary(title)
        .body(body)
        .show()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Linux desktops read the body as markup, and it carries text written by others.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// With `NEXUS_NOTIFICATION_LOG`, e2e tests get it written to a file instead of shown.
#[tauri::command]
pub async fn notify(
    app: AppHandle,
    title: String,
    body: String,
    onclick: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || match std::env::var_os("NEXUS_NOTIFICATION_LOG") {
        Some(log) => append(Path::new(&log), &title, &body),
        None => show(app, &title, &body, onclick),
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_from_others_is_not_markup() {
        assert_eq!(
            escape("<a href=\"x\">fix</a> & more"),
            "&lt;a href=\"x\"&gt;fix&lt;/a&gt; &amp; more"
        );
    }
}
