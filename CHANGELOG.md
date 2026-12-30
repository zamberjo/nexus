## v0.2.0-alpha.21 (2026-12-30)

### Fix

- **ui**: say «1 tarea» and not «1 tareas» (#80)
- **ui**: make Enter in the palette wait for its results (#77)

## v0.2.0-alpha.20 (2026-12-30)

### Feat

- **github**: choose which organizations and repositories to bring (#75)

### Fix

- **notifications**: open what a notification is about (#74)

## v0.2.0-alpha.19 (2026-12-30)

### Feat

- **ui**: add English, Portuguese, Italian and French (#70)
- **ui**: add an About dialog (#69)
- **github**: tell when someone changes a description (#68)
- **ui**: fold the comments hidden on GitHub (#67)

### Fix

- update all non-major dependencies (#73)
- **ui**: open every link in the system browser (#66)
- **release**: let a version be promoted with nothing new (#64)

## v0.2.0-alpha.18 (2026-12-30)

### Feat

- **planning**: take weekly fixed blocks off the capacity (#27)
- **planning**: choose the rules of the plan proposal (#28)
- **timetracking**: add Deep Work sessions (#29)
- **github-inbox**: notify urgent items on the desktop (#26)
- **github-inbox**: refresh by hand (#25)

### Fix

- **ui**: keep the top bar timer still while syncing (#30)
- update rust crate ureq to v3.6.1 (#60)
- update fontsource monorepo to v6 (#53)
- update rust crate rusqlite to v0.44.0 (#46)
- update rust crate sha2 to v0.11.3 (#47)
- update all non-major dependencies (#45)
- update rust crate serde_json to v1.0.157 (#37)
- update fontsource monorepo (#35)
- update rust crate serde to v1.0.230 (#36)

### Refactor

- **ui**: drop the Svelte APIs deprecated in 5.62 (#40)

## v0.2.0-alpha.17 (2026-12-24)

### Fix

- **updates**: install the new version instead of only opening it (#22)

## v0.2.0-alpha.16 (2026-12-23)

### Feat

- **planning**: add a week and sprint screen (#18)
- **github-inbox**: split each group by repository (#15)

## v0.2.0-alpha.15 (2026-12-23)

### Feat

- **updates**: tell when there is a new version and install it (#17)
- **github-inbox**: let other people's drafts be hidden (#16)
- **tasks**: offer first the PRs that close no issue yet (#14)
- **ui**: add keyboard shortcuts to the task detail (#13)
- **github**: move a reopened task to a configurable column (#11)
- **ui**: use the Nexus logo everywhere (#12)
- **ui**: hide «Para hoy» when the task is already planned (#9)

### Fix

- **github-inbox**: name the reviewer and leave out your own activity (#10)

## v0.2.0-alpha.14 (2026-12-21)

### Feat

- **ui**: add a typed message catalog for user-facing text

### Fix

- **ui**: give focus back when a modal closes and mark the palette as modal
- **tauri**: enable a Content Security Policy for the webview
- **infra**: report corrupt priority options and log swallowed IPC errors

### Refactor

- **ui**: move the shell's text and the tray menu to the message catalog
- **ui**: move the settings screens' text to the message catalog
- **ui**: move the GitHub Inbox's text to the message catalog
- **ui**: move the task detail's text to the message catalog
- **ui**: move the Kanban and estimate screens' text to the message catalog
- **ui**: move the task inbox's text to the message catalog
- **ui**: move the Today screen's text to the message catalog
- **ui**: read priority and PR state names from the catalog
- **ui**: share the help state, move age() to format and name magic numbers
- **ui**: share the sync error banner and the static column chip
- **ui**: import UI modules through a #ui alias

## v0.2.0-alpha.13 (2026-12-17)

### Feat

- **ui**: redesign 1.1 settings in six subpages

## v0.2.0-alpha.12 (2026-12-17)

### Feat

- **ui**: redesign 1.1 estimate panel and command palette

## v0.2.0-alpha.11 (2026-12-17)

### Feat

- **ui**: redesign 1.1 GitHub inbox with a narrow list, repo filter and snoozed view

## v0.2.0-alpha.10 (2026-12-17)

### Feat

- **ui**: redesign 1.1 task detail with an action bar and two columns

## v0.2.0-alpha.9 (2026-12-11)

### Feat

- **ui**: redesign 1.1 Kanban with flags, fields and a folded Done column

## v0.2.0-alpha.8 (2026-12-10)

### Feat

- **ui**: redesign 1.1 Bandeja with list, table and roadmap
- **ui**: redesign 1.1 Today view with a calmer task row
- **ui**: redesign 1.1 tokens, contrast and button system

## v0.2.0-alpha.7 (2026-12-10)

### Feat

- **github**: open, plan and time the issue a pull request closes from the inbox

## v0.2.0-alpha.6 (2026-12-10)

### Feat

- **github**: inbox screen with triage, detail, followed repos and saved searches

### Fix

- **ui**: keep the PRs casing in the followed repos legend

## v0.2.0-alpha.5 (2026-12-10)

### Feat

- **kanban**: order cards like GitHub, by priority and project position
- **ui**: context-aware shortcut help and F for the full-screen detail
- **ui**: task detail grid with project fields, copyable markdown and pinned complete

## v0.2.0-alpha.4 (2026-12-10)

### Feat

- **github**: inbox data layer with searches, notifications and triage
- **ui**: compact and comfortable list density

## v0.2.0-alpha.3 (2026-12-10)

### Feat

- **github**: link a recent pull request to the task's issue
- **github**: read and sync issue priorities from the project field
- **planning**: estimate every unestimated task from one panel
- **ui**: hide kanban columns that are not synced
- **ui**: show the issue description, comments and a live total in the task detail

### Fix

- **github**: apply a changed import filter to the tasks already imported
- **ui**: start the open task from the header timer and add shortcuts to the full-screen detail

### Perf

- **github**: fetch item details only for imported tasks and batch local reads

## v0.2.0-alpha.2 (2026-12-03)

### Feat

- **timetracking**: control the timer from the system tray
- **github**: configure each project's workflow from timer to done
- **timetracking**: log time from the task detail with just a duration

### Fix

- **ui**: drag with the pointer and explain every button in its tooltip

## v0.2.0-alpha.1 (2026-12-03)

### Feat

- **ui**: keep estimates visible and add cursors and tooltips

## v0.2.0-alpha.0 (2026-12-02)

### Feat

- **timetracking**: ask what happened after a stretch of inactivity
- **timetracking**: stop the running timer when the app closes
- **settings**: wipe all local data from settings
- **github**: open issues and pull requests in the system browser
- **ui**: show keyboard shortcuts with ?
- **ui**: pick estimates from configurable one-click presets
- **planning**: add to today's plan by issue number or title
- **ui**: edit time blocks with a day picker and typed hours
- **ui**: add palette submenus, multi-select and drag and drop
- **ui**: add the inbox with list, table and roadmap views, filters and saved views
- **ui**: open tasks in a drawer and undo actions from toasts
- **github**: show labels, assignees, comments, branch and CI checks
- **ui**: apply the new visual system with themes and a sidebar shell
- **settings**: remember the light, dark or system theme preference
- **core**: count the time tracked on each planned task per day
- **ui**: add the task detail screen with editable time blocks
- **ui**: add the Kanban board for each GitHub Project
- **ui**: add the app shell, the running timer bar and the Today view
- **core**: add the use cases behind the milestone 4 screens
- **ui**: change a task's column and estimate from the home task list
- **github**: push column and estimate changes with three-way reconciliation
- **github**: sync every Project on startup and every 10 minutes
- **github**: pull the pull requests that will close each issue
- **ui**: log time and run the timer from the home task list
- **github**: push time spent to the Project's time field when syncing
- **github**: remove tasks whose issue no longer passes the Project filter
- **ui**: sync a Project from settings and list open tasks on the home screen
- **github**: pull a Project's issues into tasks
- **core**: tie a task to the Nexus Project it was imported from
- **github**: choose which Project items are imported as tasks
- **github**: add a Project v2 by pasting its URL
- **ui**: pick Projects v2 and map their fields from the settings screen
- **github**: list Projects v2 and add one with its field mapping
- **core**: add the GitHubProjectConfig aggregate and its SQLite repository
- **ui**: connect a GitHub account from the settings screen
- **github**: connect a GitHub account with token validation
- **tauri**: keep the GitHub token in the system keychain and call GraphQL from Rust
- **di**: add composition root wired to the Tauri SQLite adapter
- **tauri**: run migrations and expose SQLite to the webview
- **application**: add daily planning use cases and the Today view query
- **application**: add task and timer use cases
- **task**: add ByTaskIdsSpec to load the tasks of a plan in one query
- **persistence**: add SQLite repositories for time entries and daily plans
- **persistence**: add SQLite task repository with spec-to-SQL translation
- **persistence**: add SqlDatabase port with a node:sqlite driver for tests
- **persistence**: add initial SQLite schema with sync outbox
- **planning**: add daily plan with capacity budget and auto-schedule
- **task**: add search query syntax for instant search
- **timetracking**: add time entries and GitHub time sync policy
- **task**: add Task aggregate linked to GitHub issues and PRs
- **timetracking**: add duration and time range value objects
- **core**: add shared kernel for the hexagonal core

### Fix

- **github**: survive heavy projects and pick up new status columns
- **tauri**: serialize keychain access and keep it off the async runtime
- **github**: list the readable Projects when the token cannot see some owners
