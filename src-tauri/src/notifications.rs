//! Desktop notifications. The webview decides what to say; clicking one
//! brings the window back where it says.

use std::io::Write;
use std::path::Path;

use notify_rust::{Notification, NotificationResponse};
use tauri::AppHandle;

use crate::tray;

fn append(log: &Path, title: &str, body: &str, onclick: &str) -> Result<(), String> {
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(log)
        .and_then(|mut file| writeln!(file, "{}", serde_json::json!([title, body, onclick])))
        .map_err(|e| e.to_string())
}

/// The handle can't change thread, so the one that shows the notification also
/// waits for the click.
fn show(app: AppHandle, title: &str, body: &str, onclick: String) -> Result<(), String> {
    let mut notification = Notification::new();
    notification.appname("Nexus").summary(title);
    #[cfg(target_os = "linux")]
    notification
        .icon("nexus")
        .body(&escape(body))
        // Without a "default" action the desktop doesn't report the click.
        .action("default", "");
    #[cfg(not(target_os = "linux"))]
    notification.body(body);
    let (sent, result) = std::sync::mpsc::channel();
    std::thread::spawn(move || match notification.show() {
        Ok(shown) => {
            let _ = sent.send(Ok(()));
            let waited = shown.wait_for_response(|response: &NotificationResponse| {
                if response.is_default_action() {
                    tray::handle(&app, &onclick);
                }
            });
            if let Err(e) = waited {
                log::warn!("notification click lost: {e}");
            }
        }
        Err(e) => {
            let _ = sent.send(Err(e.to_string()));
        }
    });
    result.recv().map_err(|e| e.to_string())?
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
        Some(log) => append(Path::new(&log), &title, &body, &onclick),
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
