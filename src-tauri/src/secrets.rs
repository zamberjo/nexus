//! Credenciales en el llavero del sistema (Keychain en macOS, Credential Manager en
//! Windows, Secret Service en Linux). El token de GitHub nunca se guarda en SQLite ni
//! llega a la webview: la webview solo puede guardarlo, borrarlo o preguntar si existe.

use serde::Serialize;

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

/// `NEXUS_KEYRING_SERVICE` aísla las credenciales de cada spec e2e.
fn service() -> String {
    std::env::var("NEXUS_KEYRING_SERVICE").unwrap_or_else(|_| DEFAULT_SERVICE.into())
}

fn github_entry() -> Result<keyring::Entry, SecretError> {
    Ok(keyring::Entry::new(&service(), GITHUB_TOKEN)?)
}

/// Token guardado, o `None` si no hay.
pub fn github_token() -> Result<Option<String>, SecretError> {
    match github_entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

#[tauri::command]
pub async fn secrets_set_github_token(token: String) -> Result<(), SecretError> {
    Ok(github_entry()?.set_password(&token)?)
}

#[tauri::command]
pub async fn secrets_clear_github_token() -> Result<(), SecretError> {
    match github_entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    }
}

#[tauri::command]
pub async fn secrets_has_github_token() -> Result<bool, SecretError> {
    Ok(github_token()?.is_some())
}
