//! Scripts of the user that run when a Deep Work session starts or ends. They
//! are files in the `hooks` folder of the app's data, like git's: the webview
//! can say which of the two events happened, but not what to run.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};
use tauri::Manager;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Hook {
    DeepWorkStart,
    DeepWorkEnd,
}

impl Hook {
    fn file_name(self) -> &'static str {
        match self {
            #[cfg(not(target_os = "windows"))]
            Hook::DeepWorkStart => "deep-work-start",
            #[cfg(not(target_os = "windows"))]
            Hook::DeepWorkEnd => "deep-work-end",
            #[cfg(target_os = "windows")]
            Hook::DeepWorkStart => "deep-work-start.cmd",
            #[cfg(target_os = "windows")]
            Hook::DeepWorkEnd => "deep-work-end.cmd",
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    title: String,
    reference: String,
    minutes: u32,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct HooksStatus {
    folder: String,
    start: bool,
    end: bool,
}

#[cfg(unix)]
fn is_runnable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.metadata()
        .is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn is_runnable(path: &Path) -> bool {
    path.is_file()
}

fn status(folder: &Path) -> HooksStatus {
    let ready = |hook: Hook| is_runnable(&folder.join(hook.file_name()));
    HooksStatus {
        folder: folder.display().to_string(),
        start: ready(Hook::DeepWorkStart),
        end: ready(Hook::DeepWorkEnd),
    }
}

/// Starts the script without waiting for it. `false` if there is none.
fn run(folder: &Path, hook: Hook, session: &Session) -> Result<bool, String> {
    let script = folder.join(hook.file_name());
    if !is_runnable(&script) {
        return Ok(false);
    }
    let mut child = Command::new(&script)
        .current_dir(folder)
        .env("NEXUS_TASK_TITLE", &session.title)
        .env("NEXUS_TASK_REFERENCE", &session.reference)
        .env("NEXUS_MINUTES", session.minutes.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    // Someone has to wait for it, or it stays as a zombie until the app quits.
    std::thread::spawn(move || child.wait());
    Ok(true)
}

fn folder(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let data = match std::env::var_os("NEXUS_DATA_DIR") {
        Some(dir) => PathBuf::from(dir),
        None => app.path().app_data_dir().map_err(|e| e.to_string())?,
    };
    Ok(data.join("hooks"))
}

#[tauri::command]
pub fn hooks_status(app: tauri::AppHandle) -> Result<HooksStatus, String> {
    folder(&app).map(|folder| status(&folder))
}

#[tauri::command]
pub fn run_hook(app: tauri::AppHandle, hook: Hook, session: Session) -> Result<bool, String> {
    run(&folder(&app)?, hook, &session)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn session() -> Session {
        Session {
            title: "Exportar $(id) \"CSV\"".into(),
            reference: "acme/api#42".into(),
            minutes: 25,
        }
    }

    fn folder_with(name: &str, mode: u32) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nexus-hooks-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let script = dir.join("deep-work-start");
        std::fs::write(
            &script,
            "#!/bin/sh\nprintf '%s|%s|%s' \"$NEXUS_TASK_TITLE\" \"$NEXUS_TASK_REFERENCE\" \"$NEXUS_MINUTES\" > out.tmp\nmv out.tmp out\n",
        )
        .unwrap();
        std::fs::set_permissions(&script, std::fs::Permissions::from_mode(mode)).unwrap();
        dir
    }

    #[test]
    fn runs_the_script_with_the_session_in_its_environment() {
        let dir = folder_with("run", 0o755);
        assert_eq!(run(&dir, Hook::DeepWorkStart, &session()), Ok(true));
        let out = dir.join("out");
        for _ in 0..200 {
            if out.exists() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        assert_eq!(
            std::fs::read_to_string(out).unwrap(),
            "Exportar $(id) \"CSV\"|acme/api#42|25"
        );
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_missing_script_or_one_without_execute_permission_does_nothing() {
        let dir = folder_with("skip", 0o644);
        assert_eq!(run(&dir, Hook::DeepWorkStart, &session()), Ok(false));
        assert_eq!(run(&dir, Hook::DeepWorkEnd, &session()), Ok(false));
        let found = status(&dir);
        assert_eq!((found.start, found.end), (false, false));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
