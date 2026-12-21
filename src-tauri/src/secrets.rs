//! Credentials in the system keychain (Keychain on macOS, Credential Manager on
//! Windows, Secret Service on Linux). The GitHub token is never stored in SQLite nor
//! reaches the webview: the webview can only set it, clear it or ask whether it exists.

use serde::Serialize;
use std::sync::Mutex;

const DEFAULT_SERVICE: &str = "dev.nexus.app";
const GITHUB_TOKEN: &str = "github-token";

#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", rename = "storage")]
pub struct SecretError {
    message: String,
}

impl From<keyring::Error> for SecretError {
    fn from(e: keyring::Error) -> Self {
        SecretError {
            message: format!("system keychain: {e}"),
        }
    }
}

/// One keychain access at a time. With Linux's Secret Service (D-Bus), two
/// simultaneous calls from different threads (e.g. the automatic sync on
/// startup and the Settings screen) could hang.
static KEYCHAIN: Mutex<()> = Mutex::new(());

fn with_keychain<T>(operation: impl FnOnce() -> Result<T, SecretError>) -> Result<T, SecretError> {
    let _guard = KEYCHAIN
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    operation()
}

/// Runs a keychain operation outside the async runtime: these are blocking
/// calls (D-Bus, Keychain) and must not tie up a Tauri thread.
async fn blocking<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, SecretError> + Send + 'static,
) -> Result<T, SecretError> {
    tauri::async_runtime::spawn_blocking(move || with_keychain(operation))
        .await
        .map_err(|e| SecretError {
            message: format!("keychain task failed: {e}"),
        })?
}

/// `NEXUS_KEYRING_SERVICE` isolates each e2e spec's credentials.
fn service() -> String {
    std::env::var("NEXUS_KEYRING_SERVICE").unwrap_or_else(|_| DEFAULT_SERVICE.into())
}

fn github_entry() -> Result<keyring::Entry, SecretError> {
    Ok(keyring::Entry::new(&service(), GITHUB_TOKEN)?)
}

/// Stored token, or `None` if there is none. Blocking: call it from a blocking thread.
pub fn github_token() -> Result<Option<String>, SecretError> {
    with_keychain(read_token)
}

fn read_token() -> Result<Option<String>, SecretError> {
    match github_entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

#[tauri::command]
pub async fn secrets_set_github_token(token: String) -> Result<(), SecretError> {
    blocking(move || Ok(github_entry()?.set_password(&token)?)).await
}

#[tauri::command]
pub async fn secrets_clear_github_token() -> Result<(), SecretError> {
    blocking(|| match github_entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    })
    .await
}

#[tauri::command]
pub async fn secrets_has_github_token() -> Result<bool, SecretError> {
    blocking(|| Ok(read_token()?.is_some())).await
}
