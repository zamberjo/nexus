<div align="center">

<img src="docs/assets/nexus-logo.svg" width="96" alt="Nexus logo" />

# Nexus

**El punto de encuentro entre tus issues, pull requests, tiempo real y asistencia inteligente.**

Planificador diario y time-tracker **local-first**, minimalista y pensado para usarse con el teclado, con integración directa con **GitHub Issues, Pull Requests y Projects v2**.

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Svelte 5](https://img.shields.io/badge/Svelte-5_runes-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![SQLite](https://img.shields.io/badge/SQLite-local--first-003B57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![Estado](https://img.shields.io/badge/estado-alpha-7c5cff)](#-roadmap)

[![CI](https://github.com/heligrafics/nexus/actions/workflows/ci.yml/badge.svg)](https://github.com/heligrafics/nexus/actions/workflows/ci.yml)
[![Última versión](https://img.shields.io/github/v/release/heligrafics/nexus?label=versi%C3%B3n&color=4F5CE0)](https://github.com/heligrafics/nexus/releases/latest)

<br />

### ⬇️ Descargar la última versión

<table>
<tr>
<td align="center" width="33%">
<h3>🪟</h3>
<b>Windows</b><br />
<sub>10 y 11 · x64</sub><br /><br />
<a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_windows_x64-setup.exe"><img src="https://img.shields.io/badge/Instalador-.exe-0078D4?style=for-the-badge" alt="Descargar el instalador .exe para Windows" /></a><br />
<sub><a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_windows_x64.msi">o el paquete .msi</a></sub>
</td>
<td align="center" width="33%">
<h3>🍎</h3>
<b>macOS</b><br />
<sub>Apple Silicon e Intel</sub><br /><br />
<a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_macos_universal.dmg"><img src="https://img.shields.io/badge/Imagen-.dmg-1D1D1F?style=for-the-badge" alt="Descargar el .dmg universal para macOS" /></a><br />
<sub>universal: un solo .dmg para los dos</sub>
</td>
<td align="center" width="33%">
<h3>🐧</h3>
<b>Linux</b><br />
<sub>x86_64</sub><br /><br />
<a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_linux_amd64.deb"><img src="https://img.shields.io/badge/Debian%20%C2%B7%20Ubuntu-.deb-E95420?style=for-the-badge" alt="Descargar el .deb para Debian y Ubuntu" /></a><br />
<sub><a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_linux_x86_64.AppImage">AppImage</a> · <a href="https://github.com/heligrafics/nexus/releases/latest/download/Nexus_linux_x86_64.rpm">.rpm (Fedora, openSUSE)</a></sub>
</td>
</tr>
</table>

<sub>Todas las versiones y sus notas, en <a href="https://github.com/heligrafics/nexus/releases">Releases</a>. Los instaladores aún no van firmados: la primera vez, Windows SmartScreen pide «Más información › Ejecutar de todas formas», y en macOS hay que abrir la app con clic derecho › Abrir (o <code>xattr -cr /Applications/Nexus.app</code>).</sub>

</div>

---

## ¿Por qué Nexus?

Las herramientas de productividad te obligan a elegir: o un planificador cómodo (Sunsama, TickTick) o una vista fiel de tu trabajo real en GitHub. Nexus une las dos cosas:

- ⚡ **Sin fricción.** Todo pasa primero en local. Arrancar un cronómetro, mover una tarea o planificar el día responde al instante, y los cambios suben a GitHub en segundo plano mediante una cola *Outbox* fiable e idempotente.
- ⌨️ **Teclado primero.** Una Command Palette (`Ctrl/⌘ K`) para todo, atajos estilo Vim y búsqueda instantánea por `#issue`, `pr:45`, repositorio o columna.
- 🔗 **Integración con GitHub.** Kanban sincronizado con las columnas de tu Project v2, PRs vinculados con su estado (Draft → Review → Merged) y tiempo imputado escrito en los Custom Fields del proyecto.
- 📅 **Presupuesto diario.** Indicas cuántas horas tienes hoy y Nexus suma tus estimaciones, avisa si te pasas y puede **auto-planificar** el día por ti.
- 🔒 **Tus datos, en tu máquina.** SQLite local, credenciales en el keychain del sistema y ningún backend obligatorio. Es open-source y, más adelante, podrás montar tu propio servidor de sincronización.

## ✨ Funcionalidades del MVP

| | Funcionalidad | Estado |
|---|---|:-:|
| 🧠 | Núcleo de dominio: tareas, time-tracking, planificación, specs y policies | ✅ |
| 🗄️ | Esquema SQLite con Outbox, FTS5 y log de eventos | ✅ |
| 💾 | Repositorios SQLite, casos de uso y Composition Root | ✅ |
| 🧪 | Tests e2e sobre la app de escritorio real | ✅ |
| ⚙️ | Configuración de GitHub (token, Project, Custom Fields, filtro de importación) | ✅ |
| 🐙 | Sync con GitHub Projects v2 (Issues, PRs, Status, estimación y tiempo imputado) | ✅ |
| 📋 | Vista Kanban sincronizada | ✅ |
| ☀️ | Vista «Hoy» con barra de capacidad y auto-planificación | ✅ |
| ⏱️ | Cronómetro activo, pausas y edición manual de bloques | ✅ |
| ⌨️ | Command Palette y navegación completa por teclado | ✅ |

### Búsqueda instantánea

```text
#42                    → issue 42 en cualquier repositorio
acme/api#42            → issue 42 de acme/api
pr:51                  → tareas con el PR #51 vinculado
repo:acme/web login    → tareas de acme/web con "login" en el título
status:"In Progress"   → columna del Kanban
is:open / is:done      → estado
configuracion          → sin distinguir mayúsculas ni tildes
```

## 🏛️ Arquitectura

Arquitectura **hexagonal (Ports & Adapters)** con **DDD táctico**. El núcleo es TypeScript puro y no sabe nada de Svelte ni de Tauri, así que podrá reutilizarse tal cual en una futura Web App, en móvil o en el servidor de sincronización.

```mermaid
flowchart LR
    UI["🖥️ UI<br/>Svelte 5 · Tailwind"] --> APP["⚙️ Application<br/>Commands · Queries"]
    APP --> DOM["🧠 Domain<br/>Entities · VOs · Policies · Specs"]
    INFRA["🔌 Infrastructure<br/>SQLite · GitHub GraphQL · Keychain"] -. implementa puertos .-> APP
    TAURI["🦀 Tauri v2<br/>Rust shell"] --- INFRA
```

**Patrones aplicados:** entidades y value objects inmutables con `T | null` explícito · `Result<T, E>` (Railway Oriented Programming) con errores tipados · Factory · Specification componible y traducible a SQL · Policy (`DailyAutoSchedulePolicy`, `TimeSyncPolicy`) · Repository · Outbox.

Las decisiones de diseño, el esquema SQLite completo y el flujo de sincronización están en **[docs/architecture.md](docs/architecture.md)**.

```text
src/
├── core/                    # 100 % TypeScript puro, portable
│   ├── shared/              # Result, Specification, Entity, ValueObject, DomainEvent, Instant/LocalDate, ClockPort
│   ├── domain/
│   │   ├── task/            # Task, LinkedPullRequest, GitHub refs, KanbanColumn, SearchQuery, TaskFactory, specs
│   │   ├── timetracking/    # TimeEntry, DurationMinutes, TimeRange, TimeSyncPolicy
│   │   └── planning/        # DailyPlan, DailyCapacity, DailyAutoSchedulePolicy, specs
│   └── application/         # Casos de uso (tasks, timetracking, planning) y puertos
├── infrastructure/
│   ├── persistence/sqlite/  # Migraciones, SqlDatabase, repositorios y traducción de specs a SQL
│   ├── settings/            # Preferencias de planificación en app_settings
│   ├── system/              # Reloj del sistema y UUIDs
│   └── di/                  # Composition Root
src-tauri/src/db.rs          # SQLite (rusqlite) y comandos db_select / db_transaction
├── ui/                      # componentes, estado compartido ($state), atajos y acciones sobre tareas
└── routes/                  # SvelteKit (SPA)
src-tauri/                   # Shell nativo Rust
tests/
├── unit/core/               # Dominio: entidades, VOs, policies, specs
├── unit/architecture.test.ts# Guarda: el core no importa frameworks
├── integration/             # Esquema, repositorios y casos de uso contra SQLite real
└── e2e/                     # WebdriverIO + tauri-driver sobre la app compilada
```

## 🚀 Desarrollo

La forma recomendada es el **devcontainer** de `.devcontainer/`. Trae Node 24, pnpm, Rust, las cabeceras de WebKitGTK/GTK que pide Tauri en Linux, `tauri-driver` con `WebKitWebDriver` para los tests e2e, Xvfb, commitizen, Claude Code y CodeGraph. El login y las sesiones de Claude Code se guardan en el volumen `nexus-claude-config`. En tu máquina solo necesitas Docker. `node_modules`, `target` y las cachés viven en volúmenes de Docker, así que no se mezclan con nada local.

```bash
# VS Code: "Dev Containers: Reopen in Container". Desde la terminal:
npx -y @devcontainers/cli@0.91.0 up --workspace-folder .
npx -y @devcontainers/cli@0.91.0 exec --workspace-folder . bash   # shell dentro del contenedor
```

Dentro del contenedor:

```bash
pnpm test            # tests unitarios + integración (Vitest)
pnpm test:e2e        # e2e sobre la app real (WebdriverIO + tauri-driver, bajo Xvfb)
pnpm check           # svelte-check + typecheck estricto del core (sin DOM ni Node)
cd src-tauri && cargo test   # puente SQLite del shell de Rust

pnpm dev             # solo la UI en el navegador
pnpm tauri dev       # app de escritorio (ver abajo para la ventana)
pnpm tauri build     # binarios para Linux (los de Windows y macOS los compila el workflow «Release»)
xvfb-run -a src-tauri/target/debug/nexus   # arrancar la app sin pantalla
```

Para ver la ventana de `pnpm tauri dev` en tu escritorio, el contenedor usa el socket X11 del host (en Wayland también vale, vía XWayland). Hay que permitirlo una vez por sesión ejecutando en el host `xhost +SI:localuser:$USER`.

**Sin contenedor:** Node ≥ 22.13 (los tests usan `node:sqlite`), pnpm ≥ 10, Rust estable y las [dependencias de Tauri v2](https://v2.tauri.app/start/prerequisites/) instaladas en el sistema.

## 🔁 Integración continua y versiones

Tres workflows en `.github/workflows/`, con cada action fijada por SHA y su versión en un comentario:

- **CI** (`ci.yml`), en cada push a `main` y en cada PR: mensajes de commit con commitizen (en las PRs), `pnpm check`, `rustfmt` y `clippy` sin warnings, Vitest, `cargo test` y los e2e sobre la app real bajo Xvfb.
- **Release** (`release.yml`), a mano desde la pestaña Actions eligiendo el incremento (alpha, beta, rc, patch, minor o major): pasa el CI, sube la versión con `scripts/release-bump.sh` (commitizen: commit `bump`, tag `vX.Y.Z` y CHANGELOG), crea la release con las notas, compila los instaladores de Linux, Windows y macOS, los adjunta y la publica como la última.
- **Renovate** (`renovate.yml`), los días laborables con una GitHub App: PRs para npm, Cargo, las actions, la imagen del devcontainer (por digest) y las versiones anotadas con `# renovate:` en el Dockerfile y los workflows. La configuración está en `renovate.json`.

Para que funcionen en el repositorio hacen falta la variable `RENOVATE_APP_CLIENT_ID` y el secreto `RENOVATE_APP_PRIVATE_KEY` de la App de Renovate, y que el workflow «Release» pueda empujar el commit de versión a `main`.

## 🗺️ Roadmap

- [x] **Hito 1 · Fundación y núcleo.** Scaffolding Tauri v2 + SvelteKit + Tailwind + TS estricto; `Result`, `Specification`, VOs, entidades inmutables, policies y tests del dominio; esquema SQLite.
- [x] **Hito 2 · Persistencia local.** Repositorios SQLite, traducción de specs a SQL, casos de uso y Composition Root.
- [x] **Hito 3 · GitHub.**
  - [x] Infraestructura e2e antes de la primera pantalla: WebdriverIO + `tauri-driver`, `pnpm test:e2e` y una base de datos aislada por fichero de spec.
  - [x] Conectar la cuenta: token en el keychain del sistema, validado contra GitHub desde la pantalla de Ajustes.
  - [x] Elegir los Projects v2 que sigue Nexus (de la lista o pegando su URL) y mapear sus Custom Fields (Status, Estimate, Time Spent) desde Ajustes.
  - [x] Filtro de importación por Project (solo asignadas a mí, columnas excluidas) y descarga de sus issues como tareas desde Ajustes, con la hora de la última sincronización.
  - [x] PRs vinculadas a cada issue (`closedByPullRequestsReferences`) con su estado.
  - [x] Subir el tiempo imputado al Custom Field de tiempo (base de GitHub + tiempo de Nexus) al sincronizar.
  - [x] Subir columna y estimación cambiadas en Nexus, con reconciliación en tres vías (si cambió en GitHub, gana GitHub).
  - [x] Sincronización automática al arrancar y cada 10 minutos.
- [x] **Hito 4 · UI.** Cada pantalla con sus tests e2e.
  - [x] Vista Hoy: plan del día con barra de capacidad editable, propuesta automática, reordenar, pendientes y alta rápida de tareas.
  - [x] Kanban por Project, con tarjetas que se mueven con ratón o con ←/→ y se suben a GitHub.
  - [x] Cronómetro siempre visible con pausa y reanudación; detalle de tarea con bloques de tiempo que se añaden, corrigen y borran.
  - [x] Command Palette (Ctrl+K) y atajos: Alt+1/2/3 para cambiar de pantalla, Ctrl+. para pausar o reanudar, j/k, Enter, x y p en Hoy.

**Rediseño** (canvas de Claude Design «Nexus · sistema de diseño y pantallas»), por capas:

- [x] **1 · Sistema visual.** Tokens claro y oscuro, tema elegible en Ajustes, barra lateral colapsable, Inter y JetBrains Mono, y las pantallas actuales con el aspecto nuevo. Hoy muestra el tiempo imputado ese día y en total.
- [x] **2 · Más contexto de GitHub.** Labels con su color, personas asignadas, comentarios, rama de la PR y estado de sus checks/CI, descargados al sincronizar y visibles en filas y tarjetas.
- [x] **3 · Drawer de detalle** sobre la vista (`?task=`, j/k, Esc, pantalla completa) con prioridad y fecha límite editables, avisos con «Deshacer» (también Ctrl+Z) y «Reintentar», y skeletons mientras cargan Hoy, Kanban, el detalle, Ajustes y la paleta.
- [x] **4 · Bandeja** (Alt+2) con vistas Lista, Tabla y Roadmap (V L / V T; V K al Kanban), filtros combinables con chips (repo, label, assignee, columna, estado de PR, planificadas hoy, sin estimar, completadas), búsqueda, agrupación, orden por columna y vistas guardadas en la barra lateral con su número de tareas.
- [x] **5 · Palette con submenús** (mover de columna, asignar y estimar la primera tarea encontrada), selección múltiple en la Bandeja con acciones en lote (mover, planificar hoy, completar con un solo «Deshacer») y drag & drop optimista en el Kanban y en el plan de Hoy.

**Comentarios de la primera prueba de uso**

- [x] Sincronización de Projects grandes: consulta más ligera, páginas que se adaptan y reintentos cuando GitHub corta la respuesta; las columnas nuevas o renombradas de Status se releen en cada descarga.
- [x] Bloques de tiempo con selector de día (también días anteriores) y horas tecleadas (`930`, `9:30`).
- [x] Añadir al plan de Hoy por `#773` o por título: planifica la existente o crea una local.
- [x] Estimación con píldoras configurables en Ajustes, horas y minutos a mano.
- [x] `?` abre la ayuda de atajos.
- [x] Abrir la issue o la PR en el navegador (botón, tecla `o` y paleta).
- [x] Borrar todos los datos desde Ajustes.
- [x] Parar el cronómetro al cerrar la app (configurable).
- [x] Al volver tras un rato sin actividad, preguntar si fue un descanso o a qué tarea imputarlo (GNOME y KDE, por D-Bus).

**Segunda ronda de comentarios**

- [x] Todo botón y todo enlace explica en su tooltip qué hace.
- [x] Arrastrar en el Kanban y en el plan de Hoy funciona en la app de escritorio (eventos de puntero; el drag & drop de HTML5 no llega a la página en Linux).
- [x] Imputar desde el detalle solo con la duración (15m, 30m, 1h, 2h o lo que se escriba) y el día.
- [x] Flujo de trabajo por Project: al iniciar el cronómetro pasa a «en curso», al completar a la columna elegida (p. ej. Tech validation), el tiempo se sube al pausar y al completar con el redondeo elegido, y completar ya no se deshace al sincronizar.

**Bandeja del sistema**

- [x] Icono en la bandeja con la tarea en marcha y su tiempo (`#773 · 0:42`), y un menú para pausar, reanudar, completar o arrancar una tarea del plan de hoy. Cerrar la ventana la deja en la bandeja; «Salir» cierra la app. En Linux necesita `libayatana-appindicator3-1`, que el `.deb` instala (Tauri la declara al usar la bandeja) y, en GNOME, la extensión «AppIndicator and KStatusNotifierItem Support»; sin bandeja, cerrar la ventana sale como antes.

**Tercera ronda de comentarios**

- [x] El cronómetro de la barra superior (y Ctrl+.) arranca la tarea abierta en detalle; `o` funciona a pantalla completa.
- [x] Cambiar el filtro de importación quita al momento las tareas que ya no pasan.
- [x] Sincronizar un Project grande es mucho más rápido: lista ligera de items y detalle solo de los tuyos, y lecturas en bloque.
- [x] Detalle con el tiempo total en grande (en vivo) y la descripción y los comentarios de la issue con formato.
- [x] Prioridades P0/P1/P2 desde el campo del Project, configurables y sincronizadas en las dos direcciones.
- [x] El Kanban oculta las columnas que no se sincronizan.
- [x] Panel «Sin estimar» (Alt+4) con aviso en la barra lateral.
- [x] Vincular una PR reciente a la issue («Development»).
- [x] Inbox de GitHub (Alt+4): menciones, reviews pedidas, asignaciones, tus PRs que piden acción, borradores y lo que sigues, con triaje desde el teclado (hecho, posponer, silenciar) que se refleja en GitHub, detalle con conversación y comentario, repos seguidos y búsquedas guardadas. «Sin estimar» pasa a Alt+5.
- [x] Inbox: tus PRs enseñan la issue que cierran; se abre (i), se planifica y se cronometra su tarea, y el detalle incluye las reviews y los comentarios de código.
- [ ] Inbox de GitHub: avisos del escritorio para lo urgente y contador en la bandeja del sistema.
- [x] Densidad compacta o cómoda en Hoy y en la Bandeja: selector en la vista, V D y Ajustes › Apariencia; cada lista puede recordar la suya.

**Cuarta ronda de comentarios**

- [x] Detalle: el id de la issue en grande y las propiedades en una rejilla con iconos y etiquetas, incluidos los campos del Project (Spent, Sprint, Domains…).
- [x] Detalle: la descripción y los comentarios antes que el tiempo; «Imputar tiempo» plegado bajo el histórico.
- [x] Detalle: «Completar» siempre a la vista abajo a la derecha, en verde; «Reabrir» en rojo.
- [x] Copiar en markdown la descripción y cada comentario.
- [x] El Kanban ordena las tarjetas como GitHub: por prioridad y, a igual prioridad, por su posición en el Project.
- [x] Atajos revisados: la ayuda (?) enseña los de la pantalla activa y esconde el resto; F para la pantalla completa del detalle (F o Esc para salir); V R para el Roadmap; todas las vistas y entradas de la barra lateral con su atajo.

**Rediseño 1.1** (canvas de Claude Design, a partir de las capturas de la app)

- [x] Fase 1: tokens con más contraste en claro y oscuro, borde propio para campos y casillas, color por columna y sistema de botones (primario, secundario, fantasma y peligro).
- [x] Fase 2: Hoy (fila compacta con ocho elementos, rejilla y acciones en hover, menú «Imputar», cabecera de columnas, capacidad con «Caben X más», estados de carga, vacío y error; ↵ abre el detalle y Ctrl+↵ cronometra).
- [x] Fase 3: Bandeja (grupos a todo el ancho que se pliegan con lo estimado, filas compacta y cómoda nuevas, tabla con prioridad en bandera, roadmap con barras del color de la columna y «Sin fecha límite» para arrastrar a una semana, barra de atajos y estados).
- [x] Fase 4: Kanban (columnas de 232 px con la suma de lo estimado, tarjeta con prioridad en bandera, Sprint y Domain, acciones al pasar el ratón, Done plegada en una pestaña, leyenda para plegar columnas, Alt ←/→ para mover, Ctrl ↵ y P).
- [x] Fase 5: detalle (barra de acciones arriba, propiedades en dos columnas, descripción recortada con «Mostrar todo», tiempo con +15m/+30m/+1h/+2h, comentar en la issue, «Completar» fijo abajo, pantalla completa en dos columnas y atajos X, P, I y Ctrl ↵).
- [x] Fase 6: Inbox (con el panel abierto, filtros en iconos con contador y filas de dos líneas de 52 px; filtro por repositorio; «Estás al día» con «Ver seguimiento» y «Ver pospuestos», y devolver un pospuesto antes de su hora).
- [x] Fase 7: Sin estimar (las estimadas se quedan con su check, progreso, «otra…», «Omitir» y «Todo está estimado») y Command Palette (pestañas por tipo con Tab, coincidencias resaltadas, vista previa de la tarea, atajos en cada acción y estados de carga y sin coincidencias).
- [x] Fase 8: Ajustes en seis subpáginas (Apariencia, Preferencias, Cuenta de GitHub, Projects, Inbox de GitHub y Datos, en `/settings/<sección>` con atajos 1–6) y alta de Project en tres pasos numerados.

**Después del MVP**

- **Fase 2 · Productividad avanzada.** Bloques fijos de calendario, reglas de arrastre de tareas, modo *Deep Work* con webhooks y scripts locales, y desglose de tareas en subtareas con un LLM (local o vía API).
- **Fase 3 · Multi-dispositivo self-hosted.** Servidor de sincronización open-source con delta-sync sobre el log de eventos, Web App y apps móviles que comparten el mismo `core/`.

## 🤝 Contribuir

1. Mantén `src/core` libre de dependencias de framework. Los tests de arquitectura fallan si no.
2. Los fallos esperados se devuelven con `Result` y un error tipado propio; no se lanzan excepciones.
3. Nada de mutar entidades: toda transición devuelve una instancia nueva.
4. Antes de abrir un PR, ejecuta `pnpm check && pnpm test`.
5. Commits con [Conventional Commits](https://www.conventionalcommits.org) (configurado con [commitizen](https://commitizen-tools.github.io/commitizen/) en `.cz.toml`).

## 📄 Licencia

Pendiente de decidir. Nexus será open-source, pero la licencia concreta aún no está elegida. Hasta entonces el repositorio no incluye fichero `LICENSE`.

---

<div align="center">
<sub>Hecho para quienes viven en GitHub y quieren que su día también.</sub>
</div>
