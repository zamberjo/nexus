//! Icono de Nexus en la bandeja del sistema: la tarea en marcha con su tiempo
//! y un menú para pausar, reanudar, completar o arrancar una tarea del plan.
//!
//! La webview es la que sabe qué hay en marcha: lo manda con `tray_update`, y
//! Rust pinta el menú y el título. Al elegir una opción, Rust avisa a la
//! webview (`tray://action`), que la ejecuta con los mismos casos de uso que la
//! ventana. «Abrir Nexus» lo resuelve Rust; «Salir» pide a la webview que
//! cierre bien (parar el cronómetro si toca, subir el tiempo) y sale.

use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager};

const TRAY_ID: &str = "nexus";
/// Si la webview no termina de cerrar en este tiempo, se sale igual.
const QUIT_FALLBACK: Duration = Duration::from_secs(8);

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RunningTask {
    pub task_id: String,
    /// `acme/api#773` o `local`.
    pub reference: String,
    pub title: String,
    pub started_at_epoch_ms: u64,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PlanTask {
    pub task_id: String,
    pub reference: String,
    pub title: String,
}

/// Menu texts in the user's language: the webview owns the catalog, Rust only renders them.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub pause: String,
    /// `{title}` is replaced with the running task's title, shortened.
    pub complete: String,
    pub stopped: String,
    pub resume: String,
    pub plan: String,
    pub open: String,
    pub quit: String,
    /// Already with its count.
    pub inbox: String,
}

/// Lo que la webview cuenta de su estado.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrayState {
    pub running: Option<RunningTask>,
    /// Hay una tarea cronometrada antes a la que volver.
    pub can_resume: bool,
    /// Tareas abiertas del plan de hoy (sin la que está en marcha).
    pub plan: Vec<PlanTask>,
    /// Unread mentions and review requests in the GitHub Inbox.
    pub urgent: u32,
    pub labels: TrayLabels,
}

/// Una línea del menú.
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Entry {
    /// `None`: separador.
    pub id: Option<String>,
    pub label: String,
    pub enabled: bool,
}

fn item(id: &str, label: String) -> Entry {
    Entry {
        id: Some(id.to_owned()),
        label,
        enabled: true,
    }
}

fn info(label: String) -> Entry {
    Entry {
        id: None,
        label,
        enabled: false,
    }
}

fn separator() -> Entry {
    Entry {
        id: None,
        label: String::new(),
        enabled: false,
    }
}

fn short(title: &str, max: usize) -> String {
    if title.chars().count() <= max {
        title.to_owned()
    } else {
        format!("{}…", title.chars().take(max - 1).collect::<String>())
    }
}

/// `h:mm` desde `started` hasta `now` (epoch ms).
pub fn elapsed(started: u64, now: u64) -> String {
    let minutes = now.saturating_sub(started) / 60_000;
    format!("{}:{:02}", minutes / 60, minutes % 60)
}

/// Texto junto al icono: la tarea en marcha y su tiempo, y lo urgente del Inbox.
pub fn title(state: &TrayState, now: u64) -> Option<String> {
    let running = state.running.as_ref().map(|r| {
        // A GitHub reference (`acme/api#773`) shows its number; a local task, its title.
        let name = r
            .reference
            .rsplit_once('#')
            .map_or_else(|| short(&r.title, 24), |(_, n)| format!("#{n}"));
        format!("{name} · {}", elapsed(r.started_at_epoch_ms, now))
    });
    let urgent = (state.urgent > 0).then(|| format!("@{}", state.urgent));
    match (running, urgent) {
        (Some(running), Some(urgent)) => Some(format!("{running} · {urgent}")),
        (running, urgent) => running.or(urgent),
    }
}

/// Las líneas del menú para ese estado.
pub fn entries(state: &TrayState, now: u64) -> Vec<Entry> {
    let labels = &state.labels;
    let mut list = Vec::new();
    match &state.running {
        Some(r) => {
            list.push(info(format!(
                "▶ {} {} · {}",
                r.reference,
                short(&r.title, 40),
                elapsed(r.started_at_epoch_ms, now)
            )));
            list.push(item("pause", labels.pause.clone()));
            list.push(item(
                "complete",
                labels.complete.replace("{title}", &short(&r.title, 30)),
            ));
        }
        None => {
            list.push(info(labels.stopped.clone()));
            if state.can_resume {
                list.push(item("resume", labels.resume.clone()));
            }
        }
    }
    if !state.plan.is_empty() {
        list.push(separator());
        list.push(info(labels.plan.clone()));
        for task in state.plan.iter().take(8) {
            list.push(item(
                &format!("start:{}", task.task_id),
                format!("{} {}", task.reference, short(&task.title, 40)),
            ));
        }
    }
    list.push(separator());
    if state.urgent > 0 {
        list.push(item("inbox", labels.inbox.clone()));
    }
    list.push(item("open", labels.open.clone()));
    list.push(item("quit", labels.quit.clone()));
    list
}

/// Estado de la bandeja que guarda Rust (lo último que mandó la webview).
#[derive(Default)]
pub struct Tray(Mutex<TrayState>);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// ¿El escritorio enseña iconos de bandeja? Lo dice el `StatusNotifierWatcher`
/// de D-Bus (KDE, XFCE, GNOME con la extensión AppIndicator). Sin él, cerrar la
/// ventana dejaría la app escondida y sin forma de volver.
pub fn available() -> bool {
    if std::env::var_os("NEXUS_TRAY_AVAILABLE").is_some() {
        return true;
    }
    #[cfg(target_os = "linux")]
    {
        use dbus::blocking::Connection;
        let Ok(connection) = Connection::new_session() else {
            return false;
        };
        let proxy = connection.with_proxy(
            "org.freedesktop.DBus",
            "/org/freedesktop/DBus",
            Duration::from_millis(500),
        );
        proxy
            .method_call::<(bool,), _, _, _>(
                "org.freedesktop.DBus",
                "NameHasOwner",
                ("org.kde.StatusNotifierWatcher",),
            )
            .map(|(owned,)| owned)
            .unwrap_or(false)
    }
    #[cfg(not(target_os = "linux"))]
    {
        true
    }
}

/// Pinta menú y título con el estado guardado.
fn refresh(app: &AppHandle) -> tauri::Result<()> {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return Ok(());
    };
    let state = app
        .state::<Tray>()
        .0
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    let now = now_ms();
    let menu = Menu::new(app)?;
    for entry in entries(&state, now) {
        match &entry.id {
            None if entry.label.is_empty() => menu.append(&PredefinedMenuItem::separator(app)?)?,
            None => menu.append(&MenuItem::new(app, &entry.label, false, None::<&str>)?)?,
            Some(id) => menu.append(&MenuItem::with_id(
                app,
                id.as_str(),
                &entry.label,
                entry.enabled,
                None::<&str>,
            )?)?,
        }
    }
    tray.set_menu(Some(menu))?;
    tray.set_title(title(&state, now))?;
    Ok(())
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Action {
    kind: String,
    task_id: Option<String>,
}

/// Lo que hace cada opción del menú (también desde `tray_activate`).
fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn handle(app: &AppHandle, id: &str) {
    if id == "inbox" || id.starts_with("inbox:") || id.starts_with("detail:") {
        show_window(app);
    }
    match id {
        "open" => show_window(app),
        "quit" => {
            let _ = app.emit("tray://quit", ());
            let handle = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(QUIT_FALLBACK);
                handle.exit(0);
            });
        }
        other => {
            let (kind, task_id) = match other.split_once(':') {
                Some((kind, task)) => (kind.to_owned(), Some(task.to_owned())),
                None => (other.to_owned(), None),
            };
            let _ = app.emit("tray://action", Action { kind, task_id });
        }
    }
}

/// Crea el icono y un hilo que actualiza el tiempo del título cada 20 s.
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Tray::default());
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Nexus")
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| handle(app, event.id().as_ref()));
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    // No menu until the webview sends its first state: the labels come from it.
    let handle = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(20));
            let running = handle
                .state::<Tray>()
                .0
                .lock()
                .map(|s| s.running.is_some())
                .unwrap_or(false);
            if running {
                let _ = refresh(&handle);
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub fn tray_update(app: AppHandle, state: TrayState) -> Result<(), String> {
    if let Ok(mut current) = app.state::<Tray>().0.lock() {
        *current = state;
    }
    refresh(&app).map_err(|e| e.to_string())
}

/// Lo que enseña ahora la bandeja: título y líneas del menú.
#[derive(Serialize)]
pub struct TraySnapshot {
    title: Option<String>,
    entries: Vec<Entry>,
}

#[tauri::command]
pub fn tray_snapshot(app: AppHandle) -> TraySnapshot {
    let state = app
        .state::<Tray>()
        .0
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    let now = now_ms();
    TraySnapshot {
        title: title(&state, now),
        entries: entries(&state, now),
    }
}

/// Elige una opción del menú como si se pulsara (el menú nativo no se puede pulsar desde las pruebas e2e).
#[tauri::command]
pub fn tray_activate(app: AppHandle, id: String) {
    handle(&app, &id);
}

/// Salir de la app (después de que la webview haya cerrado bien).
#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    const START: u64 = 1_800_000_000_000;

    fn running() -> TrayState {
        TrayState {
            running: Some(RunningTask {
                task_id: "t1".into(),
                reference: "acme/api#773".into(),
                title: "Migrar a Postgres".into(),
                started_at_epoch_ms: START,
            }),
            can_resume: true,
            plan: vec![PlanTask {
                task_id: "t2".into(),
                reference: "local".into(),
                title: "Escribir informe".into(),
            }],
            urgent: 0,
            labels: TrayLabels {
                pause: "Pausar".into(),
                complete: "Completar «{title}»".into(),
                stopped: "Sin cronómetro en marcha".into(),
                resume: "Reanudar la última tarea".into(),
                plan: "Plan de hoy".into(),
                open: "Abrir Nexus".into(),
                quit: "Salir".into(),
                inbox: "Inbox: 2 urgentes".into(),
            },
        }
    }

    #[test]
    fn urgent_inbox_items_show_next_to_the_icon_and_in_the_menu() {
        let mut state = running();
        state.urgent = 2;
        assert_eq!(title(&state, START).as_deref(), Some("#773 · 0:00 · @2"));
        state.running = None;
        assert_eq!(title(&state, START).as_deref(), Some("@2"));
        assert!(entries(&state, START).contains(&item("inbox", "Inbox: 2 urgentes".into())));
        state.urgent = 0;
        assert_eq!(title(&state, START), None);
        assert!(!ids(&entries(&state, START)).contains(&"inbox".to_owned()));
    }

    fn ids(list: &[Entry]) -> Vec<String> {
        list.iter().filter_map(|e| e.id.clone()).collect()
    }

    #[test]
    fn con_una_tarea_en_marcha_el_titulo_dice_cual_y_cuanto_lleva() {
        assert_eq!(
            title(&running(), START + 65 * 60_000),
            Some("#773 · 1:05".into())
        );
        assert_eq!(title(&TrayState::default(), START), None);
    }

    #[test]
    fn una_tarea_local_se_nombra_por_su_titulo() {
        let mut state = running();
        state.running.as_mut().unwrap().reference = "local".into();
        assert_eq!(
            title(&state, START),
            Some("Migrar a Postgres · 0:00".into())
        );
    }

    #[test]
    fn en_marcha_el_menu_ofrece_pausar_completar_y_el_plan() {
        let list = entries(&running(), START + 42 * 60_000);
        assert_eq!(list[0].label, "▶ acme/api#773 Migrar a Postgres · 0:42");
        assert_eq!(list[2].label, "Completar «Migrar a Postgres»");
        assert_eq!(
            ids(&list),
            vec!["pause", "complete", "start:t2", "open", "quit"]
        );
    }

    #[test]
    fn sin_cronometro_ofrece_reanudar_si_hay_a_que_volver() {
        let mut state = running();
        state.running = None;
        assert_eq!(
            ids(&entries(&state, START)),
            vec!["resume", "start:t2", "open", "quit"]
        );
        state.can_resume = false;
        state.plan.clear();
        assert_eq!(ids(&entries(&state, START)), vec!["open", "quit"]);
    }

    #[test]
    fn el_menu_usa_los_textos_que_manda_la_webview() {
        let mut state = running();
        state.running = None;
        let labels: Vec<String> = entries(&state, START)
            .into_iter()
            .map(|e| e.label)
            .collect();
        assert_eq!(
            labels,
            vec![
                "Sin cronómetro en marcha",
                "Reanudar la última tarea",
                "",
                "Plan de hoy",
                "local Escribir informe",
                "",
                "Abrir Nexus",
                "Salir"
            ]
        );
    }

    #[test]
    fn los_titulos_largos_se_recortan() {
        assert_eq!(short("abcdefghij", 5), "abcd…");
        assert_eq!(short("abc", 5), "abc");
    }
}
