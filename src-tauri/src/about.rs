//! What the «About» dialog shows and a bug report needs.

use serde::Serialize;

use crate::updates;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct About {
    version: String,
    package: Option<&'static str>,
    /// `null` if it was built outside a git checkout.
    commit: Option<&'static str>,
    system: String,
    webview: Option<String>,
    tauri: &'static str,
    sqlite: &'static str,
    data_folder: String,
}

fn commit() -> Option<&'static str> {
    Some(env!("NEXUS_COMMIT")).filter(|c| !c.is_empty())
}

/// «Ubuntu 24.04.1 LTS (x86_64)» where the system says its name; if not, «linux (x86_64)».
fn system() -> String {
    let named = std::fs::read_to_string("/etc/os-release")
        .ok()
        .and_then(|text| pretty_name(&text));
    let name = named.unwrap_or_else(|| std::env::consts::OS.to_owned());
    format!("{name} ({})", std::env::consts::ARCH)
}

fn pretty_name(os_release: &str) -> Option<String> {
    os_release
        .lines()
        .find_map(|line| line.strip_prefix("PRETTY_NAME="))
        .map(|name| name.trim_matches('"').to_owned())
}

#[tauri::command]
pub fn about(app: tauri::AppHandle) -> Result<About, String> {
    let build = updates::app_build(app.clone());
    Ok(About {
        version: build.version,
        package: build.package,
        commit: commit(),
        system: system(),
        webview: tauri::webview_version().ok(),
        tauri: tauri::VERSION,
        sqlite: rusqlite::version(),
        data_folder: crate::data_dir(&app)
            .map_err(|e| e.to_string())?
            .display()
            .to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_commit_it_was_built_from() {
        let commit = commit().expect("tests run in a git checkout");
        assert_eq!(commit.len(), 40);
        assert!(commit.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn reads_the_name_of_the_distribution() {
        assert_eq!(
            pretty_name("ID=debian\nPRETTY_NAME=\"Debian GNU/Linux 12 (bookworm)\"\n").as_deref(),
            Some("Debian GNU/Linux 12 (bookworm)")
        );
        assert_eq!(pretty_name("ID=x\n"), None);
    }
}
