# Nexus architecture

> Living document. It covers the decisions of Milestones 1 (domain core and schema), 2 (local persistence and use cases) and 3 (GitHub sync).

## 1. Layers and the dependency rule

```mermaid
flowchart LR
    subgraph UI["ui/ · Svelte 5 + Tailwind"]
        stores[stores] --> components[components]
        shortcuts[shortcuts]
    end
    subgraph APP["core/application"]
        commands[commands] --> ports[(ports)]
        queries[queries] --> ports
    end
    subgraph DOMAIN["core/domain · pure TS"]
        task[task] ; tt[timetracking] ; plan[planning] ; gh[github]
    end
    subgraph INFRA["infrastructure"]
        sqlite[(SQLite)] ; graphql[GitHub GraphQL] ; keychain[OS Keychain] ; di[Composition Root]
    end
    UI --> APP --> DOMAIN
    INFRA -. implements .-> ports
    INFRA -. implements .-> DOMAIN
    di --> APP
```

- `src/core` **imports nothing that isn't relative**: no Svelte, no Tauri, no Node, no npm packages. Two automatic guards enforce it:
  - `tests/unit/architecture.test.ts` fails if the core imports anything non-relative, or if the domain imports from `application/`.
  - `tsconfig.core.json` compiles the core with `lib: ["ES2023"]` and `types: []`: using `window`, `document`, `crypto` or `process` doesn't compile.
- **Repository ports** live next to their aggregate (`domain/task/task-repository.ts`…) and speak only in domain entities. **Ports that don't belong to an aggregate** live in `application/ports`: `PlanningSettingsPort`, `GitHubPort`, `SecureCredentialPort` and `GitHubConnectionStore`; later `EventBusPort`. The Projects v2 that Nexus follows are the `GitHubProjectConfig` aggregate (`domain/project/`), with its own repository.
- `ClockPort` and `IdGeneratorPort` (in `shared/`) replace `Date.now()` and `crypto.randomUUID()`, so the domain is deterministic and testable.

## 2. Core patterns

| Pattern | Where | Notes |
|---|---|---|
| `Result<T, E>` (railway) | `shared/result.ts` | `Ok`/`Err` with `map`, `andThen`, `mapErr`, `match`, and `combine` to validate several VOs. No expected failure is thrown as an exception. |
| Typed errors | `shared/errors.ts` + `domain/*/errors.ts` | Each failure reason is a class with a literal `kind`, so `switch (e.kind)` is exhaustive. |
| Value Objects | `TaskId`, `TaskTitle`, `RepositoryRef`, `GitHubIssueId`, `IssueNumber`, `GitHubPrNumber`, `PullRequestRef`, `GitHubLink`, `KanbanColumn`, `TaskPriority`, `DurationMinutes`, `TimeRange`, `DailyCapacity`, `SearchQuery`, `Instant`, `LocalDate` | Private constructor and a `static of/parse` that returns a `Result`. Structural equality; where the business needs it, custom equality (e.g. `KanbanColumn` compares by `optionId`, `RepositoryRef` ignores case). |
| Immutable entities | `Task`, `LinkedPullRequest`, `TimeEntry`, `DailyPlan` | Equality by `id`. Each transition returns a new instance carrying its `domainEvents`, and `clearEvents()` gives the clean copy once they are published. |
| `T \| null` | All entities | Only for absences the business allows (`estimate: DurationMinutes \| null` means "not estimated", which is not the same as 0 min). Correlated nulls are grouped in a VO (`GitHubLink`). |
| Factory | `TaskFactory` | `create` resolves the id and the clock; `reconstitute(snapshot)` validates every VO and invariant when reading from SQLite. `TaskSnapshot` is the flat contract (primitives only) between the domain and the adapters. |
| Specification | `ByIssueNumberSpec`, `ByPullRequestSpec`, `ByKanbanStatusSpec`, `UnscheduledTasksSpec`, `FitsInRemainingTimeSpec`, `OverdueOrCarriedOverSpec`… | The `and/or/not` composites expose their tree (`left`, `right`, `inner`) so that `SqliteTaskRepository` can translate them to `WHERE`. |
| Policy | `DailyAutoSchedulePolicy`, `TimeSyncPolicy` | Pure and deterministic. They return a *proposal* or a *decision* and never mutate anything. |

### Key decisions

- **Tracked time is not stored in `Task`.** It is computed from its `TimeEntry` rows. There is no denormalized counter that can drift, and the history stays auditable: pausing closes the running entry and resuming opens a new one.
- **`TimeSyncPolicy` pushes the absolute total, never an increment.** If a sync is retried after a failure, the result on GitHub doesn't change (idempotency). It sums in milliseconds first and rounds only once at the end, so many short sessions don't lose minutes.
- **`DailyPlan` is identified by `LocalDate`, not by a UTC instant.** "Today" is the user's today, and `ClockPort.today()` resolves it in the adapter.
- **A single running timer.** It is an invariant that spans several aggregates: the `StartTimer` use case enforces it and, as a second defense, so does a partial unique index in SQLite.

## 3. SQLite schema (migration `0001_initial.sql` and later)

```mermaid
erDiagram
    github_project_configs ||--o{ project_status_options : "columns (Status)"
    github_project_configs ||--o{ tracked_repositories : "repos"
    github_project_configs ||--o{ tasks : "items"
    tasks ||--o{ linked_pull_requests : "PRs"
    tasks ||--o{ time_entries : "sessions"
    tasks ||--o| task_time_sync : "baseline and last pushed value"
    tasks ||--o| task_remote_fields : "column and estimate reference"
    daily_plans ||--o{ daily_plan_items : "order"
    tasks ||--o{ daily_plan_items : ""
    tasks ||--|| tasks_fts : "FTS5"
    sync_outbox }o--|| tasks : "aggregate_id"
    domain_events }o--|| tasks : "aggregate_id"
```

| Table | Aggregate / purpose | Keys and invariants in the DB |
|---|---|---|
| `github_project_configs` | `GitHubProjectConfig` + `ProjectFieldMapping` + `TimeSyncPolicy` config | Ids of the Custom Fields (Status, Estimate, Time Spent) and unit of the time field. |
| `project_status_options` | Kanban columns (`KanbanColumn`) | PK `(config_id, option_id)` and `position` for the order. |
| `tasks` | `Task` | CHECK: the issue fields go all together or not at all; a Kanban column requires `gh_project_item_id`; unique `owner/repo/number` index with `NOCASE`; `version` for optimistic concurrency; `deleted_at` as a tombstone. |
| `linked_pull_requests` | `LinkedPullRequest` | PK `(task_id, node_id)` and `state` limited to draft/open/in_review/merged/closed. |
| `tasks_fts` | Instant search | Contentless FTS5 with `remove_diacritics` and prefix indexes, kept up to date by triggers. |
| `time_entries` | `TimeEntry` | `ended_at IS NULL` means the timer is running. A partial unique index prevents two running timers, and a `manual` entry is always closed. |
| `task_remote_fields` | Reference for the three-way reconciliation | Column (Status option), estimate and, since migration 0007, priority (`priority_option_id`) on which GitHub and Nexus last agreed; since migration 0006 also `issue_closed`. Migration 0004. |
| `task_time_sync` | `baselineMinutes` and `lastSyncedFieldValue` of `TimeSyncPolicy` | The baseline (what Time Spent held on GitHub when Nexus started following the issue) and the last value written successfully. Replaces `task_time_sync_state` since migration 0003. |
| `daily_plans` / `daily_plan_items` | `DailyPlan` | PK by civil date, capacity between 0 and 1440 min, items ordered by `position`. |
| `sync_outbox` | Sync queue (unused) | Exists since the initial migration, but sync doesn't use it (see "Syncing a Project"). `idempotency_key` is unique. `coalesce_key` has a partial unique index over `pending/failed`, so "last value wins" operations would merge with `UPSERT`. Backoff with `next_attempt_at` and a typed error in `last_error_kind`. |
| `domain_events` | Append-only log | Monotonic `seq` and `pushed_at` for delta sync with the self-hosted server (Phase 3). |
| `app_settings` | Preferences | Validated JSON. **Credentials are never stored here**: they go to the system keychain. |

**Conventions**: instants are stored as `INTEGER` (epoch ms UTC), civil dates as `TEXT 'YYYY-MM-DD'` and durations as `INTEGER` minutes. `NULL` is the domain's `| null`.

`tests/integration/persistence/sqlite-schema.test.ts` runs the migrations against a real SQLite (`node:sqlite`) and checks each of these constraints.

## 4. Persistence and use cases (Milestone 2)

```mermaid
flowchart LR
    UI["+page.svelte"] --> DI["createDesktopNexus()"]
    DI --> UC["Use cases<br/>core/application"]
    UC --> REPO["Sqlite*Repository"]
    REPO --> PORT[("SqlDatabase")]
    PORT -. webview .-> TAURI["TauriSqlDatabase"] -- "invoke db_select / db_transaction" --> RUST["src-tauri/src/db.rs<br/>rusqlite (bundled)"]
    PORT -. tests .-> NODE["NodeSqliteDatabase<br/>node:sqlite"]
```

**`SqlDatabase` is an infrastructure port** with two operations: `select` and `transaction(statements)`. Writes always go in a batch because the real driver sits on the other side of the IPC. Rust runs the whole batch in one transaction, so a failure never leaves half of it written. Each statement can declare `expectChanges`, and if the affected rows don't match, everything is rolled back. The repositories use it so that an `update` on something that doesn't exist becomes `NotFoundError` without reading first.

**Domain events travel in the same batch as the aggregate.** Each repository adds to the batch one `INSERT` into `domain_events` per event, signed with the installation's `device.id`, which is generated on first launch. Sync with GitHub doesn't go through an outbox: it recomputes what to push on every run (see "Syncing a Project").

**rusqlite is used instead of `tauri-plugin-sql`.** The plugin uses an sqlx pool and doesn't guarantee that a `BEGIN` and its `COMMIT`, sent as separate calls, land on the same connection. The `bundled` feature also guarantees, on every platform, an SQLite with FTS5 and `contentless_delete`. Migrations are compiled into the binary (`include_str!`), `PRAGMA user_version` counts the applied ones, and a Rust test fails if the folder holds a `.sql` not registered in `MIGRATIONS`.

**Translating specs to SQL** (`task-spec-sql.ts`). Each spec is translated to a condition on `tasks`, marked either exact or superset. The issue, PR, repository, state, column-by-id and id-list specs are exact. `TitleContainsSpec` and `ByKanbanColumnNameSpec` ignore accents, which neither `LIKE` nor `NOCASE` do, so they translate to `1 = 1` and the repository finishes the filtering in memory. `AND` and `OR` accept supersets, but `NOT` is only translated if its operand is exact.

**Use cases.** Each use case is a class with its dependencies in the constructor and an `execute` that returns `AsyncResult` with the exact union of its errors. The UI only receives the object returned by `createNexus`, which contains use cases and no repositories.

| Module | Use cases | Rules they apply |
|---|---|---|
| `tasks/` | `CreateTask`, `EditTask`, `CompleteTask`, `ReopenTask`, `SearchTasks` | An edit with no changes doesn't write. Completing stops that task's timer. |
| `timetracking/` | `StartTimer`, `StopTimer`, `LogManualTime` | A single timer: starting another stops the previous one at the same instant. Completed tasks can't be timed. |
| `planning/` | `ScheduleTasks`, `UnscheduleTask`, `ReorderPlannedTask`, `ChangeDailyCapacity`, `GetDayView`, `ProposeAutoSchedule` | `date: null` is today. A day without a plan opens with the default capacity and is only saved when it changes. Auto-scheduling proposes and `ScheduleTasks` accepts. |

`StartTimer` writes to two aggregates without a shared transaction. If the second write failed, the resulting state (previous timer stopped and none running) is consistent, and the SQLite unique index prevents the opposite case.

### Syncing a Project (Milestone 3)

`SyncGitHubProject` pulls, pushes the column, estimate and priority changed in Nexus and, last, the tracked time. `SyncAllGitHubProjects` repeats it for each Project when the app starts, every 10 minutes and after every local change. There are never two syncs at the same time.

None of this goes through `sync_outbox`. Everything that is pushed can be recomputed from the local state, so there is no queue that can be left half done. If GitHub fails, whatever is pending stays pending and the next sync retries it.

- **Tracked time:** `TimeSyncPolicy` always writes the absolute total (GitHub baseline + Nexus time), and comparing it with the last pushed value is enough.
- **Column, estimate and priority:** they are reconciled three-way against `task_remote_fields`, the last values on which GitHub and Nexus agreed. On pull, if GitHub has changed relative to that reference, GitHub wins. Otherwise the local value is kept, and the push writes to GitHub whatever differs from the reference and then moves the reference. Each field is resolved separately.

```mermaid
sequenceDiagram
    participant UI
    participant S as SyncGitHubProject
    participant DB as SQLite
    participant GH as GitHub GraphQL
    UI->>S: Sync(Project)
    S->>GH: ProjectItems (paginated)
    S->>DB: create / update / remove (tombstone) / restore tasks according to the filter
    S->>DB: column and estimate three-way against task_remote_fields
    S->>DB: time baseline of each new task = current Time Spent on GitHub
    S->>GH: column / estimate changed in Nexus
    S->>DB: task_remote_fields = what was pushed
    loop each Project task with a baseline
        S->>DB: time_entries + task_time_sync
        alt TimeSyncPolicy decides to push
            S->>GH: updateProjectV2ItemFieldValue(baseline + Nexus time, rounded)
            S->>DB: task_time_sync.last_synced_value = value
        end
    end
    S-->>UI: new · updated · removed · time pushed
```
