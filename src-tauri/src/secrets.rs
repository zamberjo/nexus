//! Credenciales en el llavero del sistema (Keychain en macOS, Credential Manager en
//! Windows, Secret Service en Linux). El token de GitHub nunca se guarda en SQLite ni
//! llega a la webview: la webview solo puede guardarlo, borrarlo o preguntar si existe.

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

/// Un único acceso al llavero a la vez. Con el Secret Service de Linux (D-Bus),
/// dos llamadas simultáneas desde hilos distintos (p. ej. la sincronización
/// automática al arrancar y la pantalla de Ajustes) podían quedarse colgadas.
static KEYCHAIN: Mutex<()> = Mutex::new(());

fn with_keychain<T>(operation: impl FnOnce() -> Result<T, SecretError>) -> Result<T, SecretError> {
    let _guard = KEYCHAIN
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    operation()
}

/// Ejecuta una operación del llavero fuera del runtime asíncrono: son llamadas
/// bloqueantes (D-Bus, Keychain) y no deben ocupar un hilo de Tauri.
async fn blocking<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, SecretError> + Send + 'static,
) -> Result<T, SecretError> {
    tauri::async_runtime::spawn_blocking(move || with_keychain(operation))
        .await
        .map_err(|e| SecretError {
            message: format!("keychain task failed: {e}"),
        })?
}

/// `NEXUS_KEYRING_SERVICE` aísla las credenciales de cada spec e2e.
fn service() -> String {
    std::env::var("NEXUS_KEYRING_SERVICE").unwrap_or_else(|_| DEFAULT_SERVICE.into())
}

fn github_entry() -> Result<keyring::Entry, SecretError> {
    Ok(keyring::Entry::new(&service(), GITHUB_TOKEN)?)
}

/// Token guardado, o `None` si no hay. Bloqueante: llamar desde un hilo de bloqueo.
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
