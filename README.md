<div align="center">

<img src="src/lib/assets/nexus-logo.svg" width="96" alt="Nexus logo" />

# Nexus

**Where your issues, pull requests and real working time meet.**

A **local-first**, keyboard-first daily planner and time tracker that works directly with **GitHub Issues, Pull Requests and Projects v2**.

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)](https://v2.tauri.app)
[![Svelte 5](https://img.shields.io/badge/Svelte-5_runes-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![SQLite](https://img.shields.io/badge/SQLite-local--first-003B57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![Status](https://img.shields.io/badge/status-alpha-7c5cff)](#-roadmap)
[![License](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
[![Vibecoded](https://img.shields.io/badge/vibecoded-with_Claude_Code-D97757)](#-how-it-is-built)

[![CI](https://github.com/zamberjo/nexus/actions/workflows/ci.yml/badge.svg)](https://github.com/zamberjo/nexus/actions/workflows/ci.yml)
[![CodeQL](https://github.com/zamberjo/nexus/actions/workflows/codeql.yml/badge.svg)](https://github.com/zamberjo/nexus/actions/workflows/codeql.yml)
[![Latest release](https://img.shields.io/github/v/release/zamberjo/nexus?label=release&color=4F5CE0)](https://github.com/zamberjo/nexus/releases/latest)

<br />

### ⬇️ Download the latest version

<table>
<tr>
<td align="center" width="33%">
<h3>🪟</h3>
<b>Windows</b><br />
<sub>10 and 11 · x64</sub><br /><br />
<a href="https://github.com/zamberjo/nexus/releases/latest/download/Nexus_windows_x64-setup.exe"><img src="https://img.shields.io/badge/Installer-.exe-0078D4?style=for-the-badge" alt="Download the .exe installer for Windows" /></a><br />
</td>
<td align="center" width="33%">
<h3>🍎</h3>
<b>macOS</b><br />
<sub>Apple Silicon and Intel</sub><br /><br />
<a href="https://github.com/zamberjo/nexus/releases/latest/download/Nexus_macos_universal.dmg"><img src="https://img.shields.io/badge/Disk_image-.dmg-1D1D1F?style=for-the-badge" alt="Download the universal .dmg for macOS" /></a><br />
<sub>universal: one .dmg for both</sub>
</td>
<td align="center" width="33%">
<h3>🐧</h3>
<b>Linux</b><br />
<sub>x86_64</sub><br /><br />
<a href="https://github.com/zamberjo/nexus/releases/latest/download/Nexus_linux_amd64.deb"><img src="https://img.shields.io/badge/Debian%20%C2%B7%20Ubuntu-.deb-E95420?style=for-the-badge" alt="Download the .deb for Debian and Ubuntu" /></a><br />
<sub><a href="https://github.com/zamberjo/nexus/releases/latest/download/Nexus_linux_x86_64.AppImage">AppImage</a> · <a href="https://github.com/zamberjo/nexus/releases/latest/download/Nexus_linux_x86_64.rpm">.rpm (Fedora, openSUSE)</a></sub>
</td>
</tr>
</table>

<sub>Every version and its notes are in <a href="https://github.com/zamberjo/nexus/releases">Releases</a>. The installers are not signed yet: the first time, Windows SmartScreen asks for «More info › Run anyway», and on macOS you open the app with right click › Open (or run <code>xattr -cr /Applications/Nexus.app</code>). The interface is in English, Spanish, Portuguese, Italian and French.</sub>

</div>

---

## Why Nexus?

Productivity tools make you choose between a comfortable planner (Sunsama, TickTick) and a faithful view of your real work on GitHub. Nexus does both:

- ⚡ **No friction.** Everything happens locally first. Starting a timer, moving a task or planning the day is instant, and changes go up to GitHub in the background. Each sync recomputes what to upload, so a retry never double-counts.
- ⌨️ **Keyboard first.** A command palette (`Ctrl K`) for everything, shortcuts on every screen and instant search by `#issue`, `pr:45`, repository or column.
- 🔗 **Built around GitHub.** A Kanban board in sync with your Project v2 columns, linked PRs with their state and checks, a GitHub Inbox for reviews and mentions, and tracked time written to the project's custom fields.
- 📅 **A daily budget.** Say how many hours you have today: Nexus adds up your estimates, warns when you go over and can plan the day for you.
- 🔒 **Your data stays on your machine.** Local SQLite, credentials in the system keychain, no mandatory backend. A self-hosted sync server is on the roadmap.

## ✨ Features

| | Feature | Status |
|---|---|:-:|
| ☀️ | «Today» view: daily plan, capacity bar, automatic planning, compact or comfortable rows | ✅ |
| 📥 | Task inbox with list, table and roadmap views, filters and saved views | ✅ |
| 📋 | Kanban board synced with GitHub Projects v2, ordered like GitHub | ✅ |
| ⏱️ | Timer with pauses, manual time blocks, idle detection and a system tray menu | ✅ |
| 🐙 | Two-way sync with Projects v2: status, estimate, priority and tracked time | ✅ |
| 🔔 | GitHub Inbox: requested reviews, mentions, assignments and your PRs, with triage | ✅ |
| 🧾 | Task detail with the issue description, comments, PRs and checks | ✅ |
| 🗓️ | Week and sprint planning, fixed weekly blocks and rules for the plan proposal | ✅ |
| 🎯 | *Deep Work* sessions: one task, a countdown and your own scripts at both ends | ✅ |
| 🏢 | Choose which organizations and repositories to bring, on each computer | ✅ |
| 🌍 | English, Spanish, Portuguese, Italian and French | ✅ |
| ⌨️ | Command palette and full keyboard navigation | ✅ |
| 🧪 | End-to-end tests on the real desktop app | ✅ |

### Instant search

```text
#42                    → issue 42 in any repository
acme/api#42            → issue 42 of acme/api
pr:51                  → tasks with PR #51 linked
repo:acme/web login    → tasks in acme/web with "login" in the title
status:"In Progress"   → Kanban column
is:open / is:done      → state
configuracion          → case and accent insensitive
```

## 🏛️ Architecture

**Hexagonal (Ports & Adapters)** with **tactical DDD**. The core is plain TypeScript and knows nothing about Svelte or Tauri, so a future web app, mobile app or sync server can reuse it as is.

```mermaid
flowchart LR
    UI["🖥️ UI<br/>Svelte 5 · Tailwind"] --> APP["⚙️ Application<br/>Use cases · Ports"]
    APP --> DOM["🧠 Domain<br/>Entities · VOs · Policies · Specs"]
    INFRA["🔌 Infrastructure<br/>SQLite · GitHub GraphQL · Keychain"] -. implements ports .-> APP
    TAURI["🦀 Tauri v2<br/>Rust shell"] --- INFRA
```

**Patterns:** immutable entities and value objects with explicit `T | null` · `Result<T, E>` (railway-oriented programming) with typed errors · Factory · composable Specifications translated to SQL · Policies (`DailyAutoSchedulePolicy`, `TimeSyncPolicy`) · Repository · three-way reconciliation with GitHub.

Design decisions, the full SQLite schema and the sync flow are in **[docs/architecture.md](docs/architecture.md)**.

```text
src/
├── core/                    # 100 % plain TypeScript, portable
│   ├── shared/              # Result, Specification, Entity, ValueObject, DomainEvent, Instant/LocalDate, ClockPort
│   ├── domain/              # task, timetracking, planning, project
│   └── application/         # use cases and ports
├── infrastructure/          # SQLite repositories and migrations, GitHub GraphQL, keychain, Tauri adapters, composition root
├── ui/                      # components, shared $state, shortcuts, message catalog (i18n)
└── routes/                  # SvelteKit (SPA)
src-tauri/                   # Rust shell: SQLite (rusqlite), GitHub calls, keychain, tray, idle detection
tests/
├── unit/                    # domain, UI logic and an architecture guard (the core imports no framework)
├── integration/             # schema, repositories and use cases against real SQLite
└── e2e/                     # WebdriverIO + tauri-driver on the built app
```

## 🚀 Development

The recommended setup is the **devcontainer** in `.devcontainer/`. It ships Node 26, pnpm, Rust, the WebKitGTK/GTK headers Tauri needs on Linux, `tauri-driver` with `WebKitWebDriver` for the e2e tests, Xvfb, commitizen, Claude Code and CodeGraph. On your machine you only need Docker, plus Node 22 or later if you start the container from a terminal with the CLI below. `node_modules`, `target` and the caches live in Docker volumes, so nothing mixes with your local files.

```bash
# VS Code: "Dev Containers: Reopen in Container". From a terminal:
npx -y @devcontainers/cli@0.93.0 up --workspace-folder .
npx -y @devcontainers/cli@0.93.0 exec --workspace-folder . bash   # shell inside the container
```

Inside the container:

```bash
pnpm test            # unit + integration tests (Vitest)
pnpm test:coverage   # the same, with a coverage summary
pnpm test:e2e        # e2e on the real app (WebdriverIO + tauri-driver, under Xvfb)
pnpm free-space      # delete build output; --all also dependencies, --dry-run only measures
pnpm check           # svelte-check + strict typecheck of the core (no DOM, no Node)
cd src-tauri && cargo test   # Rust shell: SQLite bridge, GitHub client, tray

pnpm dev             # the UI alone, in a browser
pnpm tauri dev       # the desktop app (see below for the window)
pnpm tauri build     # Linux binaries (Windows and macOS are built by the Release workflow)
xvfb-run -a src-tauri/target/debug/nexus   # start the app without a display
```

To see the `pnpm tauri dev` window on your desktop, the container uses the host's X11 socket (Wayland works too, through XWayland). Allow it once per session by running `xhost +SI:localuser:$USER` on the host.

**Without the container:** Node ≥ 22.13 (the tests use `node:sqlite`), pnpm ≥ 10, stable Rust and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/).

## 🔁 Continuous integration and releases

Workflows live in `.github/workflows/`. Every action is pinned by commit SHA with its version in a comment, and Renovate bumps both together.

- **CI** (`ci.yml`) on every push to `main` and every pull request: commit messages with commitizen (pull requests), `pnpm check`, `rustfmt`, `clippy` with no warnings, `shellcheck`, Vitest with a coverage summary, `cargo test` and the e2e suite on the real app under Xvfb.
- **CodeQL** (`codeql.yml`): security analysis of TypeScript, Rust and the workflows themselves, on pushes, pull requests and weekly.
- **Dependency review** (`dependency-review.yml`) on pull requests: fails when a new dependency brings a high-severity advisory.
- **Audit** (`audit.yml`), weekly: `cargo audit` and `pnpm audit`.
- **Release** (`release.yml`), on every push to `main`: opens or updates a pull request (branch `release`) with the next version, its CHANGELOG and everything merged since the last tag. Merging it creates the `vX.Y.Z` tag and the release with its notes, builds the Linux, Windows and macOS installers, attaches them and publishes it as the latest. The pull request proposes an alpha; to propose another increment (beta, rc, patch, minor or major), run the workflow by hand from the Actions tab. That also promotes the last alpha as it is, with nothing new merged. The CHANGELOG of a stable version gathers its alphas, betas and release candidates.
- **Renovate** (`renovate.yml`) on weekdays through a GitHub App: pull requests for npm, Cargo, the actions, the devcontainer image (by digest) and the versions marked with `# renovate:` in the Dockerfile and the workflows. Minor, patch and digest updates come in a single PR; each major, each minor of a 0.x crate and Tauri get their own. The configuration is in `renovate.json`.

The repository needs two GitHub Apps. Renovate's: the `RENOVATE_APP_CLIENT_ID` variable and the `RENOVATE_APP_PRIVATE_KEY` secret. The release app, which opens the release pull request and pushes the tag (a pull request opened with the workflow's own token would not start CI): `RELEASE_APP_CLIENT_ID` and `RELEASE_APP_PRIVATE_KEY`, stored in a `release` environment that only deploys from `main`.

## 🤖 How it is built

Nexus is a vibecoded project: it is written with [Claude Code](https://claude.com/claude-code), with a human deciding what to build and reviewing the result. The guard rails are the ones any project should have, not a substitute for them: a strict architecture checked by tests, typed errors, an end-to-end suite on the real app for every user-facing feature, and the CI above. `CLAUDE.md` holds the conventions the agent follows.

## 🗺️ Roadmap

- [x] **Milestone 1 · Foundation and core.** Tauri v2 + SvelteKit + Tailwind + strict TS; `Result`, `Specification`, VOs, immutable entities, policies and domain tests; SQLite schema.
- [x] **Milestone 2 · Local persistence.** SQLite repositories, specs translated to SQL, use cases and composition root.
- [x] **Milestone 3 · GitHub.** Account in the system keychain; Projects v2 chosen from a list or by URL with their custom fields mapped; import filter; linked PRs; tracked time, column and estimate pushed back with three-way reconciliation; automatic sync.
- [x] **Milestone 4 · UI.** Today, Kanban, timer, task detail with time blocks, command palette and shortcuts, each screen with its e2e tests.
- [x] **Redesign.** Visual system with light and dark themes, more GitHub context (labels, assignees, comments, checks), detail drawer, task inbox with list, table and roadmap, palette submenus, multi-select and drag & drop.
- [x] **Feedback rounds.** Large-project sync, time blocks on any day, adding to Today by `#773` or title, configurable estimates, open on GitHub, reset all data, stop the timer on quit, idle detection, tooltips everywhere, per-project workflow, system tray, priorities from the project, GitHub Inbox, density, copy as Markdown, Kanban ordered like GitHub, per-screen shortcut help.
- [x] **Redesign 1.1** in eight phases: tokens and buttons, Today, task inbox, Kanban, task detail, GitHub Inbox, estimate screen and palette, settings in six subpages.
- [x] **Ready for GitHub.** CI, CodeQL, dependency review, audits, releases for three platforms, Renovate, a Content Security Policy for the webview and a typed message catalog for the UI.
- [x] **Notifications.** Urgent GitHub Inbox items and changed issue descriptions on the desktop, a counter in the system tray, and clicks that open what they are about.
- [x] **Planning and focus.** Week and sprint screen, fixed weekly blocks, rules for the plan proposal, and *Deep Work* sessions that run your own scripts.
- [x] **For more people.** Interface in five languages, choosing which organizations and repositories to bring, updates from the app, and an About dialog.
- [ ] **Subtasks with an LLM.** Split a big task into smaller ones, reviewed before creating them.
- [ ] **Self-hosted, multi-device.** An open-source sync server with delta sync over the event log, plus a web app and mobile apps sharing the same `core/`.

## 🤝 Contributing

1. Keep `src/core` free of framework dependencies. The architecture tests fail otherwise.
2. Expected failures are returned as a `Result` with their own typed error; nothing throws.
3. Entities are never mutated: every transition returns a new instance.
4. User-facing text goes through the message catalog in `src/ui/i18n`.
5. Before opening a pull request, run `pnpm check && pnpm test` (and `pnpm test:e2e` if you touched the UI or `src-tauri`).
6. Commits follow [Conventional Commits](https://www.conventionalcommits.org), checked with [commitizen](https://commitizen-tools.github.io/commitizen/) (`.cz.toml`).
7. Contributions are accepted under the project's license, AGPL-3.0-or-later.

## 📄 License

Copyright © 2026 Jose Zambudio.

Nexus is free software under the [GNU Affero General Public License](LICENSE), version 3 or later. You can use it, at work too, study it, change it and share it. If you distribute a modified version, or let others use one over a network, you have to offer them its source code under the same license. It comes with no warranty.

---

<div align="center">
<sub>Made for people who live on GitHub and want their day to live there too.</sub>
</div>
