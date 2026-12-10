# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es Nexus

Nexus es un planificador diario y time-tracker de escritorio, local-first y pensado para el teclado, que se integra con GitHub (Issues, Pull Requests y Projects v2). Usa Tauri v2 (Rust), SvelteKit con Svelte 5 en modo runes, TypeScript estricto, Tailwind 4 y SQLite. No tiene backend. Más adelante habrá un servidor de sincronización self-hosted, una Web App y apps móviles que reutilizarán el mismo `src/core` (Fase 3). Por eso el núcleo no puede depender de nada específico de la plataforma.

Estado: Hitos 1 a 4 cerrados: núcleo de dominio y esquema SQLite, persistencia y casos de uso, GitHub (cuenta, Projects v2 con su mapeo y filtro, sincronización automática en las dos direcciones) y UI (vista Hoy, Kanban, detalle de tarea con bloques de tiempo, cronómetro, Command Palette y atajos). El MVP está completo. Ahora se aplica el rediseño del canvas de Claude Design «Nexus · sistema de diseño y pantallas» por fases (ver el roadmap del `README.md`): están hechas las cinco: 1 (tokens, temas y estructura con barra lateral), 2 (labels, asignados, comentarios, rama y checks de GitHub en `IssueDetails` y `LinkedPullRequest`), 3 (drawer de detalle y avisos con deshacer), 4 (Bandeja con Lista, Tabla, Roadmap, filtros y vistas guardadas) y 5 (submenús de la paleta, selección múltiple y drag & drop). El roadmap y las fases posteriores al MVP están en `README.md`. Las decisiones de diseño y el porqué de cada tabla, en `docs/architecture.md`.

## Entorno

Las dependencias del sistema (WebKitGTK/GTK, `webkit2gtk-driver`, Xvfb, Rust, `tauri-driver`, commitizen, Claude Code y CodeGraph) están en el devcontainer de `.devcontainer/`. El mantenedor no quiere instalarlas en su máquina: no le pidas `apt install`. Si hace falta una dependencia nueva, añádela al `Dockerfile`, reconstruye y verifica dentro. Los comandos que necesitan esas dependencias (`cargo`, `pnpm tauri`, los e2e) se ejecutan en el contenedor:

```bash
npx -y @devcontainers/cli@0.91.0 up --workspace-folder .                     # crear/arrancar (añade --remove-existing-container tras tocar el Dockerfile)
npx -y @devcontainers/cli@0.91.0 exec --workspace-folder . bash -lc '<cmd>'  # ejecutar dentro
```

`node_modules`, `src-tauri/target` y las cachés de cargo y pnpm son volúmenes de Docker, separados de los del host. Al usuario `node` solo se le permite ejecutar con `sudo` el script `/usr/local/bin/own-volumes`, que da propiedad de esos volúmenes; no amplíes ese permiso. Claude Code se puede usar dentro del contenedor (`claude`). Su configuración, el login y las sesiones viven en el volumen `nexus-claude-config` (`CLAUDE_CONFIG_DIR=/home/node/.claude`), así que sobreviven a reconstruir la imagen. Allí el proyecto está en `/workspaces/nexus`, de modo que sus sesiones son distintas de las del host. Para ver ventanas en el escritorio del host hace falta `xhost +SI:localuser:$USER` en el host. Para todo lo demás (tests, e2e, comprobar que la app arranca) se usa `xvfb-run -a`.

## Comandos

```bash
pnpm install
pnpm test                                   # Vitest, todo (unit + integración), una pasada
pnpm vitest run tests/unit/core/task        # una carpeta o fichero
pnpm vitest run -t "llenado voraz"          # un test por nombre (los nombres están en español)
pnpm check                                  # svelte-check + tsc -p tsconfig.core.json
pnpm typecheck:core                         # solo el core, sin DOM ni Node
pnpm dev                                    # UI en el navegador (localhost:5173)
pnpm tauri dev                              # app de escritorio
pnpm test:e2e                               # e2e: compila el binario de debug y lo prueba con WebdriverIO bajo Xvfb
cd src-tauri && cargo test                  # puente SQLite de Rust (migraciones, transacciones)
cd src-tauri && cargo clippy --all-targets  # sin warnings
```

Antes de dar algo por terminado, ejecuta `pnpm check && pnpm test && pnpm test:e2e`, y además `cargo test` si tocas `src-tauri` o una migración. Los tests de integración usan `node:sqlite`, así que hace falta Node 22.13 o superior.

## Arquitectura

Es hexagonal con DDD táctico, y la regla de dependencia se comprueba automáticamente:

- `src/core/` es TypeScript puro y solo puede tener imports relativos. `tests/unit/architecture.test.ts` falla si el core importa un paquete, Svelte, Tauri o `node:*`, o si `domain/` importa de `application/`. Además, `tsconfig.core.json` compila con `lib: ES2023` y `types: []`, de modo que `window`, `crypto` o `process` no compilan. El reloj y los ids entran por `ClockPort` e `IdGeneratorPort` (`src/core/shared/`).
- El reloj (`ClockPort`) también da `dayBounds(date)`, el inicio y el fin del día civil en la zona horaria del usuario, para contar el tiempo imputado "hoy" sin que el core conozca zonas horarias.
- Los puertos de repositorio están junto a su agregado (`domain/task/task-repository.ts`, `domain/timetracking/…`, `domain/planning/…`, `domain/project/…`). Los puertos que no pertenecen a un agregado van en `core/application/ports/`: `PlanningSettingsPort`, `GitHubPort`, `SecureCredentialPort` y `GitHubConnectionStore`; más adelante `EventBusPort`.
- Los casos de uso están en `core/application/{tasks,timetracking,planning,github}`: una clase por caso, dependencias por constructor y `execute` que devuelve `AsyncResult` con la unión exacta de errores. Los helpers comunes (`loadTask`, `loadOrOpenPlan`, `resolveDate`) están en `application/loaders.ts`. Las fechas llegan de la UI como `string | null`, donde `null` es hoy.
- Las implementaciones concretas van en `src/infrastructure/`. El cableado lo hace `createNexus` en `src/infrastructure/di/container.ts`, con inyección por constructor y sin service locator, y `createDesktopNexus` lo monta para Tauri. `src/ui/` y `src/routes/` solo usan el objeto `Nexus` que devuelve, que contiene casos de uso y nunca repositorios.
- SvelteKit funciona como SPA para Tauri: `ssr = false` en `src/routes/+layout.ts` y `adapter-static` con `fallback: 'index.html'`. La configuración de SvelteKit está en `vite.config.ts`, porque no existe `svelte.config.js`.
- La UI (`src/ui/`, `src/routes/`) se organiza así:
  - `+layout.svelte` es la estructura común:
    - barra lateral (Hoy, Projects, Ajustes, cuenta; Ctrl+B la colapsa);
    - barra superior con la ruta, el cronómetro (`TimerBar`) y el estado de la sincronización;
    - `CommandPalette`;
    - atajos globales: Ctrl+K, Alt+1 Hoy, Alt+2 Bandeja, Alt+3 Kanban, Alt+4 Sin estimar, Ctrl+, Ajustes, Ctrl+. pausar o reanudar, Ctrl+B barra lateral, Ctrl+Z deshacer y ? la ayuda de atajos (`ShortcutsHelp`, con los atajos de `src/ui/shortcut-help.ts`: si añades un atajo, añádelo también ahí).
  - El aspecto sale de los tokens `--nx-*` de `src/routes/layout.css`, expuestos a Tailwind 4 con `@theme` (`bg-surface`, `text-text-2`, `border-border`, `text-pr-merged`…). No uses colores fijos de Tailwind (`neutral-*`, `red-*`).
  - El tema oscuro es `data-theme="dark"` en `<html>`. La preferencia (sistema, claro u oscuro) se guarda en `app_settings` (`ui.theme`). Hay una copia en localStorage para que `app.html` pinte el tema antes de cargar.
  - Fuentes Inter y JetBrains Mono empaquetadas con `@fontsource-variable` (la app funciona sin red) e iconos de `@lucide/svelte`. Cifras e IDs llevan la clase `num` (monoespaciada con números tabulares).
  - El color de columna y de estado de PR sale de `src/ui/tones.ts`.
  - El detalle de una tarea es `TaskDetail`. Se usa en el drawer (`TaskDrawer`, abierto con `?task=<id>` sobre la ruta actual: `taskHref`, `openTask` y `closeTask` de `src/ui/drawer.ts`) y en `/tasks/[id]`, a pantalla completa. Los enlaces a una tarea usan `taskHref`, no `/tasks/…`. En Tauri la raíz de la URL llega como `''`, y `drawer.ts` la trata como `/`.
  - La Bandeja (`/inbox`) recibe todas las tareas de `GetInbox`. Filtra, agrupa y ordena en memoria con `src/ui/inbox-query.ts` (lógica pura con tests unitarios). La consulta vive en la URL: cambiar entre Lista, Tabla y Roadmap la conserva, y es lo que guarda una vista guardada (`SavedViewsPort`, `app_settings` → `ui.saved_views`). El core no interpreta esa consulta.
  - Los avisos están en `src/ui/toasts.svelte.ts`. `showUndo` muestra «Deshacer» y deja la acción para Ctrl+Z (fuera de los campos de texto). Las acciones reversibles de `task-actions.ts` (mover, completar, quitar del plan, borrar un bloque) reciben lo necesario para deshacerse. Un fallo nuevo de sincronización avisa con «Reintentar».
  - Las pantallas son `/` (Hoy), `/inbox`, `/kanban`, `/estimate`, `/tasks/[id]` y `/settings`.
  - La paleta tiene modos (`root`, `move`, `assign`, `estimate`): con texto escrito ofrece acciones sobre la primera tarea encontrada, y las que abren submenú devuelven `'keep-open'`. Esc o Backspace con el campo vacío vuelven al modo raíz. Asignar (`AssignTask`) escribe en GitHub al momento (`addAssigneesToAssignable`), no en la sincronización.
  - Arrastrar (tarjetas del Kanban, filas del plan de Hoy) usa eventos de puntero (`dragSource` y `dropZone` de `src/ui/pointer-drag.ts`), no el drag & drop de HTML5: en Linux, el gestor nativo de arrastre de Tauri se queda con esos eventos y nunca llegan a la página. Es optimista: la pantalla cambia antes de guardar y, si falla, vuelve a leer lo guardado. En los e2e, `dragTo` arrastra con el ratón de WebDriver (acciones de puntero reales).
  - No se usan `<input type="date">` ni `datetime-local`: en WebKitGTK apenas se dejan editar. El día se elige con `DatePicker` (‹ ›, calendario) y las horas se escriben en texto (`parseClock` acepta `9`, `930`, `9:30`).
  - «Añadir al plan…» de Hoy (`PlanAdd`) busca mientras se escribe: `#773`, `acme/api#773` o el título. `planAddChoice` (`src/ui/plan-add.ts`, puro) decide qué hace Enter: la tarea de esa issue o la de título idéntico; si no hay, crea una tarea local. Un `#número` que no está importado avisa y no crea nada.
  - Las preferencias de uso (estimaciones de un clic, parar el cronómetro al cerrar, minutos de inactividad) van juntas en `app_settings` → `ui.preferences` (`UserPreferencesPort`, `GetPreferences`, `UpdatePreferences`); la UI las comparte en `preferences` (`src/ui/preferences.svelte.ts`). Lo que falte en el JSON se lee con su valor por defecto. La estimación se elige con `EstimatePicker` (píldoras, horas y minutos, «Sin estimar»).
  - Los enlaces a GitHub no son `<a>`: no saldrían de la webview. `OpenOnGitHub` usa el puerto `ExternalBrowserPort`, que en escritorio es el comando `open_in_browser` de `src-tauri/src/browser.rs` (solo URLs `https://github.com/…`). En los e2e, `NEXUS_BROWSER_LOG` hace que Rust apunte las URLs en un fichero en vez de abrir el navegador, y `openedInBrowser()` las lee.
  - Bandeja del sistema (`src-tauri/src/tray.rs`, `src/ui/tray.svelte.ts`): la webview manda su estado con `tray_update` y Rust pinta el menú y el título (la tarea en marcha y su tiempo). Las opciones vuelven a la webview como `tray://action` y usan las mismas acciones que la ventana. Si el escritorio enseña la bandeja (hay `org.kde.StatusNotifierWatcher` en D-Bus), cerrar la ventana la esconde y se sale con «Salir», que antes ejecuta `OnAppClose` (parar el cronómetro si la preferencia lo pide). Sin bandeja, cerrar la ventana sale de la app. Los e2e fuerzan la bandeja con `NEXUS_TRAY_AVAILABLE`. Como el menú nativo no se puede pulsar, usan `trayMenu(id)` (comando `tray_activate`, que ejecuta lo mismo que el clic) y leen lo que enseña con `traySnapshot()`. Tras «Salir» la sesión de WebDriver muere, así que comprueban el resultado en el SQLite del disco con `queryAppDatabase`.
  - Inactividad: `startIdleWatch` (`src/ui/idle-watch.svelte.ts`) pregunta cada 2 s al sistema (`system_idle_ms` de `src-tauri/src/idle.rs`, D-Bus de GNOME Mutter o freedesktop ScreenSaver; `null` si no hay) y `observeIdle` (`src/ui/idle-watch.ts`, puro) detecta la vuelta. `IdlePrompt` resuelve el rato con `ResolveIdlePeriod`: seguir, descanso (corta el cronómetro en el inicio del rato y lo vuelve a arrancar) o imputarlo a una tarea. En los e2e, `NEXUS_IDLE_FILE` sustituye al escritorio y `setSystemIdle(ms)` lo escribe.
  - Tooltips: no uses `title` (el nativo de WebKitGTK no sigue el diseño). Todo botón y todo enlace lleva `data-tip` explicando qué hace, no solo cómo se llama; `tests/unit/ui/tooltips.test.ts` lo comprueba en los `.svelte`. La capa `Tooltip` lo enseña al pasar el ratón o al llegar con el teclado. Los cursores salen de reglas base en `layout.css` (pointer, text, grab, help para lo que solo informa con `data-tip`, not-allowed): no los pongas a mano. Las PRs de una fila van en `PrStack` (la principal y «+N»), que tiene ancho fijo.
  - El detalle enseña el tiempo total en grande (bloques cerrados + el que corre, cada segundo) y, en tareas de GitHub, la descripción y los comentarios: `GetIssueConversation` los pide a GitHub al abrir la tarea (no se guardan). Se pinta el `bodyHTML` de GitHub con `GitHubMarkdown`, que lo sanea con DOMPurify (`src/ui/safe-html.ts`, lista cerrada de etiquetas y atributos, `href`/`src` solo http(s)) porque la webview puede llamar a Rust. Sus enlaces de GitHub se abren con `OpenLink`; los demás se copian.
  - Densidad de las listas (Hoy y la Bandeja en Lista): compacta (una línea) o cómoda (dos, con repo, etiquetas, asignados, PR con estado, checks y comentarios). Va en `ui.preferences` (`density`, `densityPerView`, `viewDensities`); `densityFor` decide cuál aplica y `src/ui/density.svelte.ts` la cambia desde una lista (la suya si cada lista recuerda la suya; si no, la de todas). `TaskRow` recibe `density` y `variant` (`plan` o `pending`); el selector es `DensityToggle`, el atajo V D y en Ajustes `DensitySettings`.
  - El Kanban oculta las columnas excluidas del filtro de importación (no se sincronizan); la preferencia `showExcludedColumns` las enseña.
  - «Sin estimar» (`/estimate`, Alt+4) lista tus tareas abiertas sin estimación (`unestimatedTasks`, `src/ui/unestimated.ts`: las locales y las de GitHub en las que estás asignado) para estimarlas con un clic o con 1–9; la barra lateral enseña cuántas hay.
  - «Vincular PR» en el detalle lista tus PRs recientes de cualquier repo (`ListRecentPullRequests`, búsqueda `is:pr author:@me`) y vincula una con `LinkPullRequestToTask`. GitHub no tiene API para «Development»: se añade «Closes owner/repo#n» a la descripción de la PR, que es lo que GitHub usa para enlazarlas.
  - Las acciones sobre tareas que comparten las pantallas están en `src/ui/task-actions.ts`. Cada una llama al caso de uso, avisa con `notifyDataChanged()` y, si hay que subirlo, lanza `syncAllProjects()`.
  - Las pantallas releen sus datos en un `$effect` que lee `dataVersion.value` (`src/ui/data-version.svelte.ts`).
  - El cronómetro en marcha se comparte en `timer` (`src/ui/timer.svelte.ts`).
  - Los atajos se resuelven con `actionFor` (`src/ui/shortcuts.ts`). Las teclas sueltas no cuentan mientras se escribe en un campo.
- Alias: `#core/*` apunta a `src/core/*.ts`, `#infrastructure/*` a `src/infrastructure/*.ts` y `#lib/*` a `src/lib/*` (subpath imports en `package.json`). Úsalos en infraestructura, tests y UI, nunca dentro de `src/core`.

### Convenciones del núcleo

- Los fallos esperados se devuelven, no se lanzan. Todo puerto, caso de uso y adaptador devuelve `Result<T, E>` o `AsyncResult<T, E>` (`shared/result.ts`). Cada motivo de fallo es una clase propia con un `kind` literal (`shared/errors.ts` y `domain/*/errors.ts`). Para validar varios VOs a la vez está `combine([...])`.
- Entidades y VOs son inmutables. El constructor es privado, la creación pasa por `static of/parse/create` (que devuelven `Result`) y la lectura desde persistencia por `reconstitute`, que valida invariantes y no emite eventos. Cada transición devuelve una instancia nueva con el evento añadido a `domainEvents`. Quien persiste publica esos eventos y continúa con `clearEvents()`. Una transición que no cambia nada devuelve `this` y no emite evento.
- `T | null` se usa solo para una ausencia que el negocio admite, por ejemplo `estimate: null`, que significa "sin estimar" y no es lo mismo que 0. Cuando varios nulos van siempre juntos se agrupan en un VO (`GitHubLink`). En el dominio no se usa `undefined`.
- La igualdad de una entidad va por `id.equals`. Algunos VOs redefinen la igualdad a propósito: `KanbanColumn` compara por `optionId`, `RepositoryRef` ignora mayúsculas y `GitHubIssueId` compara repo + número sin `nodeId`.
- Los repositorios exponen `create` y `update` por separado y nunca hacen upsert implícito. Un `update` sobre algo que no existe devuelve `NotFoundError`. `TaskSnapshot` (`toTaskSnapshot` / `TaskFactory.reconstitute`) es el contrato plano entre `Task` y los adaptadores.
- Los compuestos de `Specification` exponen `left`, `right` e `inner` para que el adaptador SQLite traduzca a `WHERE` las specs que conozca y filtre el resto en memoria.
- Tiempo: en el dominio se usan `Instant` (epoch ms) y `LocalDate` (`YYYY-MM-DD`), nunca `Date`. Las duraciones son `DurationMinutes` enteros.
- El tiempo imputado no se guarda en `Task`: es la suma de sus `TimeEntry`. Pausar cierra la entrada en curso y reanudar abre otra nueva. `TimeSyncPolicy` suma en milisegundos, redondea una sola vez y sube siempre el total absoluto a GitHub, nunca un delta, así que reintentar desde el Outbox es idempotente.
- Las policies (`DailyAutoSchedulePolicy`, `TimeSyncPolicy`) son puras y deterministas. Devuelven una propuesta o una decisión y no modifican nada.

### Persistencia

Los repositorios (`src/infrastructure/persistence/sqlite/repositories/`) hablan con el puerto `SqlDatabase`: `select` más `transaction(statements)`. En escritorio lo implementa `TauriSqlDatabase`, que llama a los comandos `db_select` y `db_transaction` de `src-tauri/src/db.rs` (rusqlite con SQLite empaquetado). En los tests lo implementa `NodeSqliteDatabase` (`tests/support/node-sqlite.ts`). Toda escritura va en un único lote: la fila del agregado, sus filas hijas y un `INSERT` en `domain_events` por evento (`DomainEventLog`). Un `update` lleva `expectChanges: 1` y, si no afecta a ninguna fila, se convierte en `NotFoundError`. Las filas se leen con `readRow`/`RowReader`, y una fila corrupta se reporta como `StorageError`, sin lanzar excepciones. Una spec nueva de `Task` que tenga equivalente fiel en SQL se añade a `task-spec-sql.ts`; si no lo tiene, se filtra en memoria sin hacer nada más.

El esquema está en `src/infrastructure/persistence/sqlite/migrations/0001_initial.sql` y `tests/integration/persistence/sqlite-schema.test.ts` lo prueba contra SQLite real. El esquema replica invariantes del dominio con CHECKs e índices únicos parciales (por ejemplo, un solo cronómetro activo o columna de Kanban solo si la issue está en un Project). Si cambias una invariante, cámbiala en los dos sitios y añade un test en cada lado.

Otras reglas del esquema:

- Las migraciones existentes no se editan. Cada cambio va en una migración nueva numerada, que hay que registrar en `MIGRATIONS` (`src-tauri/src/db.rs`). Si no se registra, un test de Rust falla. Los tests de TypeScript las cargan todas de la carpeta.
- La tabla `tasks_fts` es FTS5 contentless con `contentless_delete`, lo que exige SQLite 3.43 o superior.
- La sincronización con GitHub no usa `sync_outbox` (la tabla existe desde la migración inicial, sin usar). Todo lo que se sube se recalcula en cada sincronización: el tiempo como total absoluto (`PushTimeSpent`) y columna y estimación por reconciliación en tres vías contra `task_remote_fields`, lo último en lo que coincidían GitHub y Nexus (`PushTaskFields`). Ver `docs/architecture.md`.
- Lo que se sube a Time Spent es base + tiempo de Nexus. La base (`task_time_sync.baseline_minutes`) es lo que tenía el campo en GitHub la primera vez que la descarga vio la tarea, y no se vuelve a tocar: así no se borra el tiempo apuntado fuera de Nexus.
- Cada descarga relee el campo Status del Project (`refreshColumns`): las columnas guardadas al configurarlo se quedan viejas si en GitHub se añaden o renombran opciones. Los items se piden en dos pasos: una lista ligera de todos (páginas de 100, bajan a la mitad hasta 25 si GitHub corta la consulta por pesada) y el detalle (labels, PRs, checks) solo de los que se importan o se actualizan (`ItemDetails`, por ids, en lotes de 25). La descarga lee de una vez las tareas, referencias y estados de tiempo del Project y no escribe nada que no cambie: `github-sync-performance.test.ts` pone límites a peticiones y llamadas a la base, y Rust reintenta tres veces un 502/503/504 o un 200 sin cuerpo. `FakeGitHub.emptyResponseAbovePageSize` simula ese corte.
- Flujo de trabajo de cada Project (`ProjectWorkflow`, columnas `on_start_option_id` y `on_complete_option_id`): `StartTimer` y `CompleteTask` mueven la tarea con `moveByWorkflow` (`application/tasks/workflow.ts`). Al iniciar solo avanza, nunca devuelve una tarea a una columna anterior. Planificar no mueve. `ConfigureProjectWorkflow` cambia también el redondeo y el cambio mínimo del tiempo. El tiempo nunca se sube con el cronómetro en marcha, así que la UI sincroniza tras cada cambio de cronómetro (`timer.svelte.ts`), al resolver un rato inactivo y al cerrar la app (con un tope de 4 s).
- La descarga escribe las tareas con `updateIfUnchanged` (solo si su `updated_at` sigue siendo el que leyó): corre en segundo plano y no debe pisar un cambio que el usuario hace mientras tanto. Si la tarea ha cambiado, se salta y la siguiente sincronización la reconcilia.
- Prioridad: cada Project puede leerla de un campo single-select (`ProjectPriority`, migración 0007; al añadirlo se detecta uno que empiece por «Priori»). El nivel sale del orden de las opciones: la primera (P0) es urgente, luego alta, media y el resto baja (`priorityOptionsInOrder`). Se reconcilia en tres vías como columna y estimación (`task_remote_fields.priority_option_id`), y la UI enseña el nombre de GitHub (`priorityName`).
- Completar en Nexus no cierra la issue. La descarga solo reabre una tarea completada si la issue estaba cerrada y se ha reabierto, o si en GitHub la han movido de columna respecto a la referencia (`task_remote_fields.issue_closed` y `status_option_id`).
- `syncAllProjects` (`src/ui/sync-status.svelte.ts`) nunca ejecuta dos sincronizaciones a la vez: la reconciliación en tres vías necesita que descarga y subida no se intercalen.
- Quitar una tarea es un tombstone (`deleted_at`): conserva sus `time_entries`, y la descarga la restaura si su issue vuelve a pasar el filtro.
- Borrar todos los datos (`ResetAllData`, en Ajustes) vacía las tablas de `WIPED_TABLES` (`src/infrastructure/settings/sqlite-local-data.ts`), deja `app_settings` como la deja la migración inicial y quita el token del llavero. Una tabla nueva hay que añadirla a `WIPED_TABLES`: `tests/integration/application/reset.test.ts` compara la lista con el esquema.
- `PRAGMA foreign_keys = ON` lo activa el adaptador en cada conexión.
- Las credenciales de GitHub van al keychain del sistema y nunca a SQLite. El token lo guarda y lo lee Rust (`src-tauri/src/secrets.rs`), y las llamadas a GitHub también salen de Rust (`github_graphql` en `src-tauri/src/github.rs`): la webview nunca ve el token. TypeScript construye las consultas e interpreta las respuestas (`src/infrastructure/github/`).

### Tests

Regla del mantenedor: todo debe estar testeado y los tests deben ser e2e.

- Ningún cambio se da por terminado sin tests que lo cubran. Esto incluye funcionalidad, correcciones de bugs y cambios en `src-tauri` o en migraciones.
- Toda funcionalidad que el usuario pueda usar necesita un test e2e que la recorra en la app de escritorio real: UI de Svelte → casos de uso → IPC de Tauri → SQLite en disco, sin mocks ni dobles en ese camino. Un test unitario o de integración no sustituye al e2e; solo lo complementa para cubrir casos límite del dominio.
- Los e2e están en `tests/e2e/specs/*.e2e.ts` (Mocha + `expect` de WebdriverIO) y se lanzan con `pnpm test:e2e` dentro del devcontainer. El script compila el binario de debug (`pnpm tauri build --debug --no-bundle`) y ejecuta `tests/e2e/run.sh`, que abre un bus D-Bus propio, desbloquea un gnome-keyring (el llavero real donde Rust guarda el token) y lanza `wdio` bajo `xvfb-run`. Por cada fichero de spec, `tests/e2e/wdio.conf.ts` arranca un `tauri-driver` con un `NEXUS_DATA_DIR` temporal (base de datos vacía), un `NEXUS_KEYRING_SERVICE` propio (llavero vacío) y un GitHub falso nuevo en `NEXUS_GITHUB_API_URL`. Los tests de un mismo fichero comparten app, base de datos, llavero y GitHub falso.
- GitHub nunca es real en los tests: tanto Vitest como los e2e usan `FakeGitHub` (`tests/support/fake-github.ts`), un servidor HTTP que responde como la API GraphQL según el nombre de la operación (`query Viewer { … }`), registra cada petición con su token y puede simular rate limit. Cada consulta nueva de `GraphQLGitHubAdapter` necesita su operación en `FakeGitHub`. En los e2e se controla con `fakeGitHub()` de `tests/e2e/support.ts`.
- En los e2e, los elementos se localizan por `data-testid`, no por clases de Tailwind ni por textos que puedan cambiar. `getText` de WebKitWebDriver devuelve `""` en elementos con `truncate` (overflow + nowrap) aunque se vean: en esos, lee `textContent` y comprueba aparte que se ven con `toBeDisplayed`. Antes de dar por bueno un e2e nuevo, comprueba que falla si rompes lo que prueba.
- Particularidades de WebDriver y WebKit, con su helper en `tests/e2e/support.ts`:
  - `setValue` vacía el campo antes de escribir y dispara un `change` intermedio con el campo vacío. Para los campos que se guardan al salir (estimación, capacidad), usa `commitInput`.
  - Un clic nada más arrancar la app se pierde mientras SvelteKit monta su enrutador. `openSettings` y `connectGitHub` esperan a que cargue Hoy.
  - WebKitWebDriver no acepta `setValue('')`, y `clearValue()` no dispara `input`: para vaciar un campo que reacciona a `input`, usa `fillInput(id, '')`.
  - Un elemento de WebdriverIO obtenido por selector se vuelve a buscar en cada consulta: para esperar a que un elemento concreto se repinte, márcalo con un atributo desde `browser.execute` y espera a que no quede ninguno con esa marca.
  - La línea de estado de Hoy (`db-status`) es solo para lectores de pantalla. `appReady()` espera a que diga "hoy …" leyendo su `textContent`.
  - Los atajos se envían con `browser.keys` y las teclas de `KEY`. `blur()` quita antes el foco para que las teclas sueltas lleguen como atajos.
- Los e2e tienen su propio `tests/e2e/tsconfig.json`, porque los globals de Mocha y WebdriverIO chocan con los tipos de Vitest. `pnpm check` también lo compila.

Los tests de Vitest están en `tests/unit/` y `tests/integration/{persistence,application}/`. Los repositorios y los casos de uso se prueban contra SQLite real en memoria con `testApp()` (`tests/support/app.ts`), que monta repositorios reales, `TestClock` (un reloj que se mueve con `set(iso)`) e ids secuenciales. No se usan dobles de repositorios. Se agrupan con `describe` por regla de negocio, y los nombres de `describe` e `it` están en español y describen el flujo. Los helpers están en `tests/support/fixtures.ts`: `unwrap`/`unwrapErr`, `at()`, `day()`, `FixedClock`, `SequentialIds` y `aTask(overrides)`, que reconstituye una tarea válida a partir de un snapshot. No se testea que la inmutabilidad "funcione": se testea la transición, es decir, qué estado produce y cuándo falla.

## Commits y versionado

- El título del commit sigue Conventional Commits (commitizen, `cz_conventional_commits`) y va en inglés: `feat(core): …`, `fix(planning): …`, `build(tauri): …`, `docs: …`, `test: …`, `chore: …`. Valídalo con `cz check --message "<título>"` o `cz check --rev-range <rango>`.
- El cuerpo del commit va en español y con el estilo de la skill `/humano`: prosa directa, qué cambia y por qué, con datos concretos, sin relleno, sin listas decorativas y sin resumen final.
- Los commits van directamente a `main`, en pasos pequeños que cuenten la historia del desarrollo. Cada commit debe pasar `pnpm check && pnpm test`, y `pnpm test:e2e` si toca UI o `src-tauri`.
- La configuración de commitizen está en `.cz.toml`. La versión sale de `package.json` y `cz bump` la propaga a `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`, con tags `vX.Y.Z` y CHANGELOG incremental. Las versiones las publica el mantenedor a mano: no ejecutes `cz bump`, no crees tags y no toques la versión si no te lo pide.

## Decisiones pendientes

- La licencia del proyecto está sin decidir. `Cargo.toml` tiene `license = ""` y `package.json` no tiene el campo. No añadas un `LICENSE` ni rellenes esos campos hasta que el mantenedor lo decida.
