//! Cliente HTTP mínimo para la API GraphQL de GitHub. Rust añade el token del
//! llavero a cada petición; las consultas y la interpretación de las respuestas
//! viven en TypeScript (`src/infrastructure/github`).

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::{Value, json};

use crate::secrets;

const DEFAULT_ENDPOINT: &str = "https://api.github.com/graphql";
const USER_AGENT: &str = "nexus-desktop";

/// Error serializado hacia TypeScript, que lo traduce a los errores tipados del core.
#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind")]
pub enum GitHubError {
    #[serde(rename = "notConnected")]
    NotConnected,
    #[serde(rename = "auth")]
    Auth { message: String },
    #[serde(rename = "rateLimit")]
    RateLimit {
        message: String,
        #[serde(rename = "resetsAtEpochMs")]
        resets_at_epoch_ms: u64,
    },
    #[serde(rename = "network")]
    Network { message: String },
    #[serde(rename = "http")]
    Http { status: u16, message: String },
    #[serde(rename = "storage")]
    Storage { message: String },
}

/// `NEXUS_GITHUB_API_URL` apunta los tests e2e a un GitHub falso local.
fn endpoint() -> String {
    std::env::var("NEXUS_GITHUB_API_URL").unwrap_or_else(|_| DEFAULT_ENDPOINT.into())
}

pub fn graphql(
    endpoint: &str,
    token: &str,
    query: &str,
    variables: &Value,
) -> Result<Value, GitHubError> {
    let mut response = ureq::post(endpoint)
        .header("Authorization", &format!("bearer {token}"))
        .header("User-Agent", USER_AGENT)
        .config()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(30)))
        .build()
        .send_json(json!({ "query": query, "variables": variables }))
        .map_err(|e| GitHubError::Network {
            message: e.to_string(),
        })?;

    let status = response.status().as_u16();
    let header = |name: &str| {
        response
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned)
    };
    let rate_remaining = header("x-ratelimit-remaining");
    let rate_reset = header("x-ratelimit-reset").and_then(|v| v.parse::<u64>().ok());
    let retry_after = header("retry-after").and_then(|v| v.parse::<u64>().ok());
    let body: Result<Value, _> = response.body_mut().read_json();
    let message = body
        .as_ref()
        .ok()
        .and_then(|b| b.get("message"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();

    match status {
        200..=299 => body.map_err(|e| GitHubError::Http {
            status,
            message: format!("invalid JSON response: {e}"),
        }),
        401 => Err(GitHubError::Auth { message }),
        403 | 429 if rate_remaining.as_deref() == Some("0") || retry_after.is_some() => {
            let resets_at_epoch_ms = match (rate_reset, retry_after) {
                (Some(reset), _) if rate_remaining.as_deref() == Some("0") => reset * 1000,
                (_, Some(seconds)) => now_ms() + seconds * 1000,
                _ => now_ms() + 60_000,
            };
            Err(GitHubError::RateLimit {
                message,
                resets_at_epoch_ms,
            })
        }
        _ => Err(GitHubError::Http { status, message }),
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[tauri::command]
pub async fn github_graphql(query: String, variables: Value) -> Result<Value, GitHubError> {
    // El token se lee en el hilo de bloqueo, igual que la petición: el llavero es bloqueante.
    tauri::async_runtime::spawn_blocking(move || {
        let token = secrets::github_token()
            .map_err(|e| GitHubError::Storage {
                message: format!("{e:?}"),
            })?
            .ok_or(GitHubError::NotConnected)?;
        graphql(&endpoint(), &token, &query, &variables)
    })
    .await
        .map_err(|e| GitHubError::Network {
            message: e.to_string(),
        })?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::sync::mpsc;
    use std::thread;

    /// Servidor HTTP de un solo uso: responde `response` y devuelve la petición recibida.
    fn serve_once(response: &'static str) -> (String, mpsc::Receiver<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/graphql", listener.local_addr().unwrap());
        let (tx, rx) = mpsc::channel();
        thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream);
            let mut head = String::new();
            let mut length = 0;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                    length = v.trim().parse().unwrap();
                }
                head.push_str(&line);
                if line == "\r\n" {
                    break;
                }
            }
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            reader.get_mut().write_all(response.as_bytes()).unwrap();
            tx.send(head + &String::from_utf8(body).unwrap()).unwrap();
        });
        (url, rx)
    }

    #[test]
    fn envia_la_consulta_con_el_token_y_devuelve_el_json() {
        let (url, request) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 36\r\n\r\n{\"data\":{\"viewer\":{\"login\":\"octo\"}}}",
        );
        let body = graphql(
            &url,
            "ghp_secret",
            "query Viewer { viewer { login } }",
            &json!({}),
        )
        .unwrap();
        assert_eq!(body, json!({ "data": { "viewer": { "login": "octo" } } }));
        let request = request.recv().unwrap().to_ascii_lowercase();
        assert!(request.contains("authorization: bearer ghp_secret"));
        assert!(request.contains("user-agent: nexus-desktop"));
        assert!(request.contains("query viewer"));
    }

    #[test]
    fn un_401_es_un_error_de_autenticacion() {
        let (url, _) = serve_once(
            "HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: 29\r\n\r\n{\"message\":\"Bad credentials\"}",
        );
        let error = graphql(&url, "bad", "query { viewer { login } }", &json!({})).unwrap_err();
        assert_eq!(
            error,
            GitHubError::Auth {
                message: "Bad credentials".into()
            }
        );
    }

    #[test]
    fn un_403_sin_cuota_es_rate_limit_con_la_hora_de_reinicio() {
        let (url, _) = serve_once(
            "HTTP/1.1 403 Forbidden\r\nX-RateLimit-Remaining: 0\r\nX-RateLimit-Reset: 1795000000\r\nContent-Length: 2\r\n\r\n{}",
        );
        let error = graphql(&url, "t", "query { viewer { login } }", &json!({})).unwrap_err();
        assert_eq!(
            error,
            GitHubError::RateLimit {
                message: String::new(),
                resets_at_epoch_ms: 1_795_000_000_000
            }
        );
    }

    #[test]
    fn un_200_que_no_es_json_es_un_error_y_no_un_null() {
        let (url, _) = serve_once("HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello");
        let error = graphql(&url, "t", "q", &json!({})).unwrap_err();
        assert!(matches!(error, GitHubError::Http { status: 200, .. }));
    }

    #[test]
    fn otro_estado_http_conserva_el_codigo() {
        let (url, _) = serve_once("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n");
        let error = graphql(&url, "t", "query { viewer { login } }", &json!({})).unwrap_err();
        assert!(matches!(error, GitHubError::Http { status: 502, .. }));
    }

    #[test]
    fn sin_servidor_es_un_error_de_red() {
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let error = graphql(
            &format!("http://127.0.0.1:{port}/graphql"),
            "t",
            "q",
            &json!({}),
        )
        .unwrap_err();
        assert!(matches!(error, GitHubError::Network { .. }));
    }

    #[test]
    fn los_errores_se_serializan_como_espera_typescript() {
        assert_eq!(
            serde_json::to_value(GitHubError::NotConnected).unwrap(),
            json!({ "kind": "notConnected" })
        );
        assert_eq!(
            serde_json::to_value(GitHubError::RateLimit {
                message: "m".into(),
                resets_at_epoch_ms: 5
            })
            .unwrap(),
            json!({ "kind": "rateLimit", "message": "m", "resetsAtEpochMs": 5 })
        );
    }
}
