//! App updates: asks GitHub for the latest release and, when the user accepts,
//! downloads its installer, checks it against the SHA-256 GitHub publishes and
//! installs it (Linux) or opens it (Windows and macOS).
//! Only this repository's release files can be downloaded and installed: the
//! webview must not be able to launch anything else.

use std::ffi::OsStr;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::Manager;
use tauri::ipc::Channel;
use tauri::utils::{config::BundleType, platform::bundle_type};

use crate::github::{self, GitHubError};

const REPOSITORY: &str = "zamberjo/nexus";
const DOWNLOADS: &str = "https://github.com/zamberjo/nexus/releases/download/";
/// Installers are around 10 MB (the AppImage, 80 MB): anything larger is not ours.
const MAX_INSTALLER_BYTES: u64 = 300 * 1024 * 1024;

#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum InstallError {
    Network { message: String },
    Rejected { message: String },
    Failed { message: String },
    Cancelled { message: String },
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(tag = "phase", rename_all = "camelCase")]
pub enum InstallProgress {
    /// `percent` is `null` if the server doesn't say the size.
    Downloading {
        percent: Option<u8>,
    },
    Installing,
}

fn failed(e: impl ToString) -> InstallError {
    InstallError::Failed {
        message: e.to_string(),
    }
}

#[derive(Debug, Serialize)]
pub struct AppBuild {
    pub version: String,
    pub package: Option<&'static str>,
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

#[tauri::command]
pub async fn latest_release() -> Result<Value, GitHubError> {
    tauri::async_runtime::spawn_blocking(|| github::latest_release(&github::api_base(), REPOSITORY))
        .await
        .map_err(|e| GitHubError::Network {
            message: e.to_string(),
        })?
}

/// `test_base` also admits the fake GitHub of the e2e tests.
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

fn download(
    url: &str,
    name: &str,
    sha256: &str,
    dir: &Path,
    progress: &dyn Fn(InstallProgress),
) -> Result<PathBuf, InstallError> {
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
    let total = response.body().content_length().filter(|&bytes| bytes > 0);
    let mut file = std::fs::File::create(&path).map_err(failed)?;
    let mut reader = response
        .body_mut()
        .with_config()
        .limit(MAX_INSTALLER_BYTES)
        .reader();
    let mut hasher = Sha256::new();
    let mut buffer = [0; 64 * 1024];
    let mut received = 0;
    let mut reported = None;
    progress(InstallProgress::Downloading { percent: None });
    loop {
        let read = reader.read(&mut buffer).map_err(|e| network(&e))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
        file.write_all(&buffer[..read]).map_err(failed)?;
        received += read as u64;
        let percent = total.map(|total| (received * 100 / total).min(100) as u8);
        if percent != reported {
            reported = percent;
            progress(InstallProgress::Downloading { percent });
        }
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

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum InstallOutcome {
    Installed,
    /// The system has the installer open and the user has to finish there.
    Opened,
}

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn package_manager_args(path: &Path) -> Option<Vec<&OsStr>> {
    let command: &[&str] = match path.extension()?.to_str()? {
        "deb" => &["apt-get", "install", "-y"],
        "rpm" => &["rpm", "-U"],
        _ => return None,
    };
    Some(
        command
            .iter()
            .map(OsStr::new)
            .chain([path.as_os_str()])
            .collect(),
    )
}

/// Installs with the package manager as root: `pkexec` asks for the password in
/// a desktop dialog. Opening the package is not enough, because many desktops
/// only show its contents. `None` if this system has no way to ask.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn install_as_root(pkexec: &OsStr, path: &Path) -> Option<Result<(), InstallError>> {
    let output = Command::new(pkexec)
        .args(package_manager_args(path)?)
        .stdin(Stdio::null())
        .output()
        .ok()?;
    match output.status.code() {
        Some(0) => Some(Ok(())),
        Some(126) => Some(Err(InstallError::Cancelled {
            message: "the password dialog was dismissed".into(),
        })),
        // No authentication agent running.
        Some(127) => None,
        _ => Some(Err(failed(String::from_utf8_lossy(&output.stderr).trim()))),
    }
}

fn open_installer(path: &Path) -> Result<InstallOutcome, InstallError> {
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
        .map(|_| InstallOutcome::Opened)
        .map_err(failed)
}

fn install(path: &Path) -> Result<InstallOutcome, InstallError> {
    #[cfg(target_os = "linux")]
    if let Some(result) = install_as_root(OsStr::new("pkexec"), path) {
        return result.map(|()| InstallOutcome::Installed);
    }
    open_installer(path)
}

#[tauri::command]
pub async fn install_update(
    app: tauri::AppHandle,
    url: String,
    sha256: String,
    progress: Channel<InstallProgress>,
) -> Result<InstallOutcome, InstallError> {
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
        // The window may be gone: the installation goes on without anyone watching.
        let report = |step| drop(progress.send(step));
        let path = download(&url, name, &sha256, &dir, &report)?;
        report(InstallProgress::Installing);
        install(&path)
    })
    .await
    .map_err(failed)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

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
        let steps = std::cell::RefCell::new(vec![]);
        let sha = Sha256::digest(b"nexus")
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>();
        let path = download(
            &serve("nexus"),
            "Nexus.deb",
            &sha.to_uppercase(),
            &dir,
            &|step| steps.borrow_mut().push(step),
        )
        .unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "nexus");
        assert_eq!(
            steps.into_inner(),
            [None, Some(100)].map(|percent| InstallProgress::Downloading { percent })
        );
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_download_with_another_sha256_is_rejected_and_deleted() {
        let dir = temp("bad");
        let error = download(
            &serve("tampered"),
            "Nexus.deb",
            &"0".repeat(64),
            &dir,
            &|_| (),
        )
        .unwrap_err();
        assert!(matches!(error, InstallError::Rejected { .. }));
        assert!(!dir.join("Nexus.deb").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// A test that forks while another one is still writing its script inherits
    /// the open file, and Linux refuses to run it ("text file busy").
    #[cfg(unix)]
    static FAKE_PKEXEC: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[cfg(unix)]
    fn fake_pkexec(name: &str, script: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let dir = temp(name);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("pkexec");
        std::fs::write(&path, format!("#!/bin/sh\n{script}\n")).unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    #[cfg(unix)]
    #[test]
    fn the_package_manager_installs_the_file_as_root() {
        let _one_at_a_time = FAKE_PKEXEC
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let pkexec = fake_pkexec("args", "echo \"$@\" > \"$(dirname \"$0\")/args\"");
        let run = |file| install_as_root(pkexec.as_os_str(), Path::new(file));
        let args = || std::fs::read_to_string(pkexec.with_file_name("args")).unwrap();
        assert_eq!(run("/tmp/Nexus.deb"), Some(Ok(())));
        assert_eq!(args(), "apt-get install -y /tmp/Nexus.deb\n");
        assert_eq!(run("/tmp/Nexus.rpm"), Some(Ok(())));
        assert_eq!(args(), "rpm -U /tmp/Nexus.rpm\n");
        assert_eq!(run("/tmp/Nexus.dmg"), None);
        std::fs::remove_dir_all(pkexec.parent().unwrap()).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn dismissing_the_password_is_not_a_failure_and_without_an_agent_it_falls_back() {
        let _one_at_a_time = FAKE_PKEXEC
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let outcome = |name, script| {
            let pkexec = fake_pkexec(name, script);
            let result = install_as_root(pkexec.as_os_str(), Path::new("/tmp/Nexus.deb"));
            std::fs::remove_dir_all(pkexec.parent().unwrap()).unwrap();
            result
        };
        assert!(matches!(
            outcome("dismissed", "exit 126"),
            Some(Err(InstallError::Cancelled { .. }))
        ));
        assert_eq!(outcome("no-agent", "exit 127"), None);
        assert_eq!(
            outcome("locked", "echo 'dpkg is locked' >&2; exit 100"),
            Some(Err(failed("dpkg is locked")))
        );
        let missing = OsStr::new("/nonexistent/pkexec");
        assert_eq!(install_as_root(missing, Path::new("/tmp/Nexus.deb")), None);
    }

    #[test]
    fn without_network_it_is_a_network_error() {
        let error = download("http://127.0.0.1:1/x", "x", "", &temp("net"), &|_| ()).unwrap_err();
        assert!(matches!(error, InstallError::Network { .. }));
    }
}
