//! App updates: asks GitHub for the latest release and, when the user accepts,
//! downloads its installer, checks it against the SHA-256 GitHub publishes and
//! hands it to the system, which asks for confirmation as with any package.
//! Only this repository's release files can be downloaded and opened: the
//! webview must not be able to launch anything else.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::Manager;
use tauri::utils::{config::BundleType, platform::bundle_type};

use crate::github::{self, GitHubError};

const REPOSITORY: &str = "zamberjo/nexus";
const DOWNLOADS: &str = "https://github.com/zamberjo/nexus/releases/download/";
/// Installers are around 10 MB (the AppImage, 80 MB): anything larger is not ours.
const MAX_INSTALLER_BYTES: u64 = 300 * 1024 * 1024;

/// Error serialized to TypeScript (`TauriAppUpdates`).
#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum InstallError {
    Network { message: String },
    Rejected { message: String },
    Failed { message: String },
}

fn failed(e: impl ToString) -> InstallError {
    InstallError::Failed {
        message: e.to_string(),
    }
}

/// Version running and how it was installed (`null` in a development build).
#[derive(Debug, Serialize)]
pub struct AppBuild {
    version: String,
    package: Option<&'static str>,
}

fn package_name(bundle: BundleType) -> Option<&'static str> {
    match bundle {
        BundleType::Deb => Some("deb"),
        BundleType::Rpm => Some("rpm"),
        BundleType::AppImage => Some("appimage"),
        BundleType::Nsis => Some("nsis"),
        BundleType::App | BundleType::Dmg => Some("dmg"),
        _ => None,
    }
}

/// `NEXUS_PACKAGE=deb` makes e2e tests, which run a bare binary, pass as an installed package.
#[tauri::command]
pub fn app_build(app: tauri::AppHandle) -> AppBuild {
    let forced = std::env::var("NEXUS_PACKAGE").is_ok_and(|p| p == "deb");
    AppBuild {
        version: app.package_info().version.to_string(),
        package: if forced {
            Some("deb")
        } else {
            bundle_type().and_then(package_name)
        },
    }
}

/// The latest published release, as GitHub's REST API returns it, with its
/// notes in HTML; `null` if there is none. The repository is public: no token.
#[tauri::command]
pub async fn latest_release() -> Result<Value, GitHubError> {
    tauri::async_runtime::spawn_blocking(|| github::latest_release(&github::api_base(), REPOSITORY))
        .await
        .map_err(|e| GitHubError::Network {
            message: e.to_string(),
        })?
}

/// File name of an installer URL, if the URL is one of this repository's
/// release files. `test_base` also admits the fake GitHub of the e2e tests.
fn installer_name<'a>(url: &'a str, test_base: Option<&str>) -> Option<&'a str> {
    let test_prefix = test_base.map(|base| format!("{base}/releases/download/"));
    let path = url
        .strip_prefix(DOWNLOADS)
        .or_else(|| url.strip_prefix(test_prefix.as_deref()?))?;
    let (tag, name) = path.split_once('/')?;
    let plain = |s: &str| {
        !s.is_empty()
            && !s.starts_with('.')
            && s.chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
    };
    (plain(tag) && plain(name)).then_some(name)
}

/// Downloads `url` into `dir` and checks its SHA-256. A file that doesn't match is deleted.
fn download(url: &str, name: &str, sha256: &str, dir: &Path) -> Result<PathBuf, InstallError> {
    let network = |e: &dyn std::fmt::Display| InstallError::Network {
        message: e.to_string(),
    };
    let mut response = ureq::get(url)
        .header("User-Agent", github::USER_AGENT)
        .config()
        .timeout_global(Some(Duration::from_secs(600)))
        .build()
        .call()
        .map_err(|e| network(&e))?;
    std::fs::create_dir_all(dir).map_err(failed)?;
    let path = dir.join(name);
    let mut file = std::fs::File::create(&path).map_err(failed)?;
    let mut reader = response
        .body_mut()
        .with_config()
        .limit(MAX_INSTALLER_BYTES)
        .reader();
    let mut hasher = Sha256::new();
    let mut buffer = [0; 64 * 1024];
    loop {
        let read = reader.read(&mut buffer).map_err(|e| network(&e))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
        file.write_all(&buffer[..read]).map_err(failed)?;
    }
    drop(file);
    let actual: String = hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if !actual.eq_ignore_ascii_case(sha256) {
        let _ = std::fs::remove_file(&path);
        return Err(InstallError::Rejected {
            message: format!("{name}: unexpected SHA-256 {actual}"),
        });
    }
    Ok(path)
}

/// Opens the installer: the package manager on Linux and macOS, the installer itself on Windows.
fn open_installer(path: &Path, log: Option<&Path>) -> Result<(), InstallError> {
    if let Some(log) = log {
        return std::fs::write(log, path.display().to_string()).map_err(failed);
    }
    #[cfg(target_os = "windows")]
    let mut command = Command::new(path);
    #[cfg(target_os = "macos")]
    let mut command = Command::new("open");
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let mut command = Command::new("xdg-open");
    #[cfg(not(target_os = "windows"))]
    command.arg(path);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
        .map_err(failed)
}

/// Downloads, checks and opens an installer. With `NEXUS_INSTALLER_LOG`, e2e
/// tests get the path written to a file instead of opening it.
#[tauri::command]
pub async fn install_update(
    app: tauri::AppHandle,
    url: String,
    sha256: String,
) -> Result<(), InstallError> {
    let dir = match std::env::var_os("NEXUS_DATA_DIR") {
        Some(dir) => PathBuf::from(dir),
        None => app.path().app_cache_dir().map_err(failed)?,
    }
    .join("updates");
    tauri::async_runtime::spawn_blocking(move || {
        let test_base = std::env::var_os("NEXUS_GITHUB_API_URL").map(|_| github::api_base());
        let name = installer_name(&url, test_base.as_deref()).ok_or(InstallError::Rejected {
            message: "not a Nexus release file".into(),
        })?;
        let path = download(&url, name, &sha256, &dir)?;
        let log = std::env::var_os("NEXUS_INSTALLER_LOG").map(PathBuf::from);
        open_installer(&path, log.as_deref())
    })
    .await
    .map_err(failed)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    /// Serves `body` once and returns the base URL.
    fn serve(body: &'static str) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = [0; 2048];
            let _ = stream.read(&mut request).unwrap();
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            )
            .unwrap();
        });
        base
    }

    fn temp(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("nexus-updates-{name}-{}", std::process::id()))
    }

    #[test]
    fn only_this_repositorys_release_files_are_accepted() {
        let good =
            "https://github.com/zamberjo/nexus/releases/download/v0.3.0/Nexus_linux_amd64.deb";
        assert_eq!(installer_name(good, None), Some("Nexus_linux_amd64.deb"));
        for bad in [
            "https://github.com/evil/nexus/releases/download/v1/Nexus.deb",
            "https://github.com.evil.example/zamberjo/nexus/releases/download/v1/Nexus.deb",
            "https://github.com/zamberjo/nexus/releases/download/v1/../../x.deb",
            "https://github.com/zamberjo/nexus/releases/download/v1/a/b.deb",
            "https://github.com/zamberjo/nexus/releases/download/v1/",
            "https://github.com/zamberjo/nexus/releases/download/v1/.bashrc",
            "http://127.0.0.1:1234/releases/download/v1/Nexus.deb",
        ] {
            assert_eq!(installer_name(bad, None), None, "{bad}");
        }
        assert_eq!(
            installer_name(
                "http://127.0.0.1:1234/releases/download/v1/Nexus.deb",
                Some("http://127.0.0.1:1234")
            ),
            Some("Nexus.deb")
        );
    }

    #[test]
    fn a_download_with_the_published_sha256_is_kept() {
        let dir = temp("ok");
        // sha256("nexus")
        let sha = Sha256::digest(b"nexus")
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>();
        let path = download(&serve("nexus"), "Nexus.deb", &sha.to_uppercase(), &dir).unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "nexus");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_download_with_another_sha256_is_rejected_and_deleted() {
        let dir = temp("bad");
        let error = download(&serve("tampered"), "Nexus.deb", &"0".repeat(64), &dir).unwrap_err();
        assert!(matches!(error, InstallError::Rejected { .. }));
        assert!(!dir.join("Nexus.deb").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn without_network_it_is_a_network_error() {
        let error = download("http://127.0.0.1:1/x", "x", "", &temp("net")).unwrap_err();
        assert!(matches!(error, InstallError::Network { .. }));
    }
}
