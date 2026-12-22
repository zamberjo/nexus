//! Minimal HTTP client for the GitHub GraphQL API. Rust adds the keychain
//! token to every request; queries and response parsing live in TypeScript
//! (`src/infrastructure/github`).

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::{Value, json};

use crate::secrets;

const DEFAULT_ENDPOINT: &str = "https://api.github.com/graphql";
pub const USER_AGENT: &str = "nexus-desktop";

/// Error serialized to TypeScript, which maps it to the core's typed errors.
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

/// `NEXUS_GITHUB_API_URL` points e2e tests at a local fake GitHub.
fn endpoint() -> String {
    std::env::var("NEXUS_GITHUB_API_URL").unwrap_or_else(|_| DEFAULT_ENDPOINT.into())
}

pub fn graphql(
    endpoint: &str,
    token: &str,
    query: &str,
    variables: &Value,
) -> Result<Value, GitHubError> {
    let response = ureq::post(endpoint)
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
    interpret(response)
}

/// REST calls the webview may request: read the user's notifications, mark a
/// thread as read (PATCH) or done (DELETE), and mute it (PUT on its
/// subscription). Nothing else.
fn rest_call_allowed(method: &str, path: &str) -> bool {
    let thread = |rest: &str| !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit());
    match method {
        "GET" => {
            (path == "/notifications" || path.starts_with("/notifications?"))
                && path
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "/?&=-_.:%".contains(c))
        }
        "PATCH" | "DELETE" => path
            .strip_prefix("/notifications/threads/")
            .is_some_and(thread),
        "PUT" => path
            .strip_prefix("/notifications/threads/")
            .and_then(|rest| rest.strip_suffix("/subscription"))
            .is_some_and(thread),
        _ => false,
    }
}

/// REST API base: the GraphQL endpoint without `/graphql` (`https://api.github.com`, or the tests' fake GitHub).
fn rest_base(graphql_endpoint: &str) -> String {
    graphql_endpoint
        .strip_suffix("/graphql")
        .unwrap_or(graphql_endpoint)
        .to_owned()
}

/// Base URL of the REST API in use.
pub fn api_base() -> String {
    rest_base(&endpoint())
}

/// The latest published release of a public repository, with its notes in
/// HTML; `null` if it has none. Sent without the user's token.
pub fn latest_release(base: &str, repository: &str) -> Result<Value, GitHubError> {
    let response = ureq::get(format!("{base}/repos/{repository}/releases/latest"))
        .header("Accept", "application/vnd.github.html+json")
        .header("User-Agent", USER_AGENT)
        .config()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(30)))
        .build()
        .call()
        .map_err(|e| GitHubError::Network {
            message: e.to_string(),
        })?;
    match interpret(response) {
        Err(GitHubError::Http { status: 404, .. }) => Ok(Value::Null),
        result => result,
    }
}

/// Call to the GitHub REST API (only `rest_call_allowed`) with the keychain
/// token. A 2xx response with no body (204, 205) is returned as `null`.
pub fn rest_call(
    base: &str,
    token: &str,
    method: &str,
    path: &str,
    body: Option<&Value>,
) -> Result<Value, GitHubError> {
    if !rest_call_allowed(method, path) {
        return Err(GitHubError::Http {
            status: 400,
            message: format!("call not allowed: {method} {path}"),
        });
    }
    let url = format!("{base}{path}");
    let auth = format!("bearer {token}");
    let response = match method {
        "GET" | "DELETE" => {
            let builder = if method == "GET" {
                ureq::get(&url)
            } else {
                ureq::delete(&url)
            };
            builder
                .header("Authorization", &auth)
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/vnd.github+json")
                .config()
                .http_status_as_error(false)
                .timeout_global(Some(Duration::from_secs(30)))
                .build()
                .call()
        }
        _ => {
            let builder = if method == "PATCH" {
                ureq::patch(&url)
            } else {
                ureq::put(&url)
            };
            builder
                .header("Authorization", &auth)
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/vnd.github+json")
                .config()
                .http_status_as_error(false)
                .timeout_global(Some(Duration::from_secs(30)))
                .build()
                .send_json(body.cloned().unwrap_or(Value::Null))
        }
    }
    .map_err(|e| GitHubError::Network {
        message: e.to_string(),
    })?;
    if matches!(response.status().as_u16(), 204 | 205) {
        return Ok(Value::Null);
    }
    interpret(response)
}

/// Maps GitHub's response (status, rate-limit headers and JSON body) to a `Value` or a `GitHubError`.
fn interpret(mut response: ureq::http::Response<ureq::Body>) -> Result<Value, GitHubError> {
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
            message: format!("GitHub returned an empty or invalid response ({e})"),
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

/// Attempts on a transient GitHub failure.
const ATTEMPTS: u32 = 3;

/// Whether the request is worth retrying. GitHub answers 502/503/504, or a 200
/// with no body, when a heavy query times out on its side.
fn is_transient(error: &GitHubError) -> bool {
    match error {
        GitHubError::Http { status, .. } => matches!(status, 200..=299 | 502..=504),
        GitHubError::Network { .. } => true,
        _ => false,
    }
}

/// `graphql` with up to `ATTEMPTS` attempts on transient failures, waiting
/// `backoff`, then twice that, and so on.
pub fn graphql_with_retry(
    endpoint: &str,
    token: &str,
    query: &str,
    variables: &Value,
    backoff: Duration,
) -> Result<Value, GitHubError> {
    let mut wait = backoff;
    let mut attempt = 1;
    loop {
        match graphql(endpoint, token, query, variables) {
            Err(error) if attempt < ATTEMPTS && is_transient(&error) => {
                std::thread::sleep(wait);
                wait *= 2;
                attempt += 1;
            }
            result => return result,
        }
    }
}

/// The user's notifications (REST). They only work with a classic token with
/// the `notifications` or `repo` scope; with a fine-grained one GitHub answers 403.
#[tauri::command]
pub async fn github_rest(
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, GitHubError> {
    tauri::async_runtime::spawn_blocking(move || {
        let token = secrets::github_token()
            .map_err(|e| GitHubError::Storage {
                message: format!("{e:?}"),
            })?
            .ok_or(GitHubError::NotConnected)?;
        rest_call(
            &rest_base(&endpoint()),
            &token,
            &method,
            &path,
            body.as_ref(),
        )
    })
    .await
    .map_err(|e| GitHubError::Network {
        message: e.to_string(),
    })?
}

#[tauri::command]
pub async fn github_graphql(query: String, variables: Value) -> Result<Value, GitHubError> {
    // The token is read on the blocking thread, like the request: the keychain blocks.
    tauri::async_runtime::spawn_blocking(move || {
        let token = secrets::github_token()
            .map_err(|e| GitHubError::Storage {
                message: format!("{e:?}"),
            })?
            .ok_or(GitHubError::NotConnected)?;
        graphql_with_retry(
            &endpoint(),
            &token,
            &query,
            &variables,
            Duration::from_millis(500),
        )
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

    /// One-shot HTTP server: answers `response` and returns the request it received.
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
    fn sends_the_query_with_the_token_and_returns_the_json() {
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
    fn the_latest_release_is_asked_for_without_a_token_and_a_404_means_there_is_none() {
        let (url, request) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 21\r\n\r\n{\"tag_name\":\"v0.3.0\"}",
        );
        let release = latest_release(&rest_base(&url), "acme/app").unwrap();
        assert_eq!(release, json!({ "tag_name": "v0.3.0" }));
        let request = request.recv().unwrap().to_ascii_lowercase();
        assert!(request.starts_with("get /repos/acme/app/releases/latest "));
        assert!(!request.contains("authorization"));

        let (url, _) = serve_once(
            "HTTP/1.1 404 Not Found\r\nContent-Type: application/json\r\nContent-Length: 23\r\n\r\n{\"message\":\"Not Found\"}",
        );
        assert_eq!(
            latest_release(&rest_base(&url), "acme/app").unwrap(),
            Value::Null
        );
    }

    #[test]
    fn a_401_is_an_authentication_error() {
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
    fn a_403_with_no_quota_left_is_a_rate_limit_with_the_reset_time() {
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
    fn a_200_that_is_not_json_is_an_error_not_a_null() {
        let (url, _) = serve_once("HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello");
        let error = graphql(&url, "t", "q", &json!({})).unwrap_err();
        assert!(matches!(error, GitHubError::Http { status: 200, .. }));
    }

    /// Server that answers each request with the next entry of `responses`.
    fn serve_sequence(responses: Vec<&'static str>) -> (String, mpsc::Receiver<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/graphql", listener.local_addr().unwrap());
        let (tx, rx) = mpsc::channel();
        thread::spawn(move || {
            for response in responses {
                let (stream, _) = listener.accept().unwrap();
                let mut reader = BufReader::new(stream);
                let mut length = 0;
                loop {
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                        length = v.trim().parse().unwrap();
                    }
                    if line == "\r\n" {
                        break;
                    }
                }
                let mut body = vec![0; length];
                reader.read_exact(&mut body).unwrap();
                reader.get_mut().write_all(response.as_bytes()).unwrap();
                let _ = tx.send(());
            }
        });
        (url, rx)
    }

    const EMPTY_200: &str = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    const OK_200: &str = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"data\":{}}";

    #[test]
    fn an_empty_200_is_retried_and_the_next_response_is_used() {
        let (url, served) = serve_sequence(vec![EMPTY_200, EMPTY_200, OK_200]);
        let body =
            graphql_with_retry(&url, "t", "q", &json!({}), Duration::from_millis(1)).unwrap();
        assert_eq!(body, json!({ "data": {} }));
        assert_eq!(served.try_iter().count(), 3);
    }

    #[test]
    fn after_three_empty_attempts_returns_the_error() {
        let (url, _) = serve_sequence(vec![EMPTY_200, EMPTY_200, EMPTY_200]);
        let error =
            graphql_with_retry(&url, "t", "q", &json!({}), Duration::from_millis(1)).unwrap_err();
        assert!(
            matches!(error, GitHubError::Http { status: 200, .. }),
            "{error:?}"
        );
    }

    #[test]
    fn a_401_is_not_retried() {
        let (url, served) = serve_sequence(vec![
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}",
            OK_200,
        ]);
        let error =
            graphql_with_retry(&url, "t", "q", &json!({}), Duration::from_millis(1)).unwrap_err();
        assert!(matches!(error, GitHubError::Auth { .. }));
        assert_eq!(served.try_iter().count(), 1);
    }

    #[test]
    fn only_notification_calls_are_allowed() {
        assert!(rest_call_allowed("GET", "/notifications"));
        assert!(rest_call_allowed(
            "GET",
            "/notifications?all=false&per_page=50"
        ));
        assert!(!rest_call_allowed("GET", "/user"));
        assert!(!rest_call_allowed("GET", "/notifications/../user"));
        assert!(!rest_call_allowed("GET", "/notificationsx"));
        assert!(!rest_call_allowed("GET", "/notifications?x=1 2"));
        assert!(rest_call_allowed("PATCH", "/notifications/threads/123"));
        assert!(rest_call_allowed("DELETE", "/notifications/threads/123"));
        assert!(rest_call_allowed(
            "PUT",
            "/notifications/threads/123/subscription"
        ));
        assert!(!rest_call_allowed(
            "DELETE",
            "/notifications/threads/12/../../user"
        ));
        assert!(!rest_call_allowed("PUT", "/notifications/threads/12"));
        assert!(!rest_call_allowed("POST", "/notifications"));
        assert!(!rest_call_allowed("DELETE", "/notifications/threads/"));
        assert_eq!(
            rest_base("http://127.0.0.1:9/graphql"),
            "http://127.0.0.1:9"
        );
        assert_eq!(
            rest_base("https://api.github.com/graphql"),
            "https://api.github.com"
        );
    }

    #[test]
    fn rest_get_sends_the_token_and_returns_the_json() {
        let (url, request) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n[]",
        );
        let base = rest_base(&url);
        // serve_once reads a Content-Length body: a GET has none, so it reads 0 bytes.
        let body = rest_call(&base, "ghp_secret", "GET", "/notifications?all=false", None).unwrap();
        assert_eq!(body, json!([]));
        let request = request.recv().unwrap().to_ascii_lowercase();
        assert!(request.starts_with("get /notifications?all=false"));
        assert!(request.contains("authorization: bearer ghp_secret"));
        assert!(rest_call(&base, "t", "GET", "/user", None).is_err());
    }

    #[test]
    fn marking_a_thread_done_answers_with_no_body() {
        let (url, request) = serve_once("HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n");
        let body = rest_call(
            &rest_base(&url),
            "t",
            "DELETE",
            "/notifications/threads/42",
            None,
        )
        .unwrap();
        assert_eq!(body, Value::Null);
        assert!(
            request
                .recv()
                .unwrap()
                .to_ascii_lowercase()
                .starts_with("delete /notifications/threads/42")
        );
    }

    #[test]
    fn other_http_statuses_keep_their_code() {
        let (url, _) = serve_once("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n");
        let error = graphql(&url, "t", "query { viewer { login } }", &json!({})).unwrap_err();
        assert!(matches!(error, GitHubError::Http { status: 502, .. }));
    }

    #[test]
    fn no_server_is_a_network_error() {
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
    fn errors_serialize_as_typescript_expects() {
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
