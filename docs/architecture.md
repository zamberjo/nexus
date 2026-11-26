# Arquitectura de Nexus

> Documento vivo. Describe las decisiones de los Hitos 1 (núcleo de dominio y esquema) y 2 (persistencia local y casos de uso).

## 1. Capas y regla de dependencia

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
    subgraph DOMAIN["core/domain · TS puro"]
        task[task] ; tt[timetracking] ; plan[planning] ; gh[github]
    end
    subgraph INFRA["infrastructure"]
        sqlite[(SQLite)] ; graphql[GitHub GraphQL] ; keychain[OS Keychain] ; di[Composition Root]
    end
    UI --> APP --> DOMAIN
    INFRA -. implementa .-> ports
    INFRA -. implementa .-> DOMAIN
    di --> APP
```

- `src/core` **no importa nada que no sea relativo**: ni Svelte, ni Tauri, ni Node, ni paquetes npm. Lo vigilan dos guardas automáticas:
  - `tests/unit/architecture.test.ts` falla si el core importa algo que no sea relativo, o si el dominio importa de `application/`.
  - `tsconfig.core.json` compila el core con `lib: ["ES2023"]` y `types: []`: usar `window`, `document`, `crypto` o `process` no compila.
- Los **puertos de repositorio** viven junto a su agregado (`domain/task/task-repository.ts`…) y solo hablan en entidades de dominio. Los **puertos que no son de un agregado** viven en `application/ports`: `PlanningSettingsPort`, `GitHubPort`, `SecureCredentialPort` y `GitHubConnectionStore`; más adelante `EventBusPort`. Los Projects v2 que sigue Nexus son el agregado `GitHubProjectConfig` (`domain/project/`), con su propio repositorio.
- `ClockPort` e `IdGeneratorPort` (en `shared/`) sustituyen a `Date.now()` y `crypto.randomUUID()`: el dominio es determinista y testeable.

## 2. Patrones del núcleo

| Patrón | Dónde | Notas |
|---|---|---|
| `Result<T, E>` (railway) | `shared/result.ts` | `Ok`/`Err` con `map`, `andThen`, `mapErr`, `match`, y `combine` para validar varios VOs. Ningún fallo esperado se lanza como excepción. |
| Errores tipados | `shared/errors.ts` + `domain/*/errors.ts` | Cada motivo de fallo es una clase con un `kind` literal, así que `switch (e.kind)` es exhaustivo. |
| Value Objects | `TaskId`, `TaskTitle`, `RepositoryRef`, `GitHubIssueId`, `IssueNumber`, `GitHubPrNumber`, `PullRequestRef`, `GitHubLink`, `KanbanColumn`, `TaskPriority`, `DurationMinutes`, `TimeRange`, `DailyCapacity`, `SearchQuery`, `Instant`, `LocalDate` | Constructor privado y `static of/parse` que devuelve un `Result`. Igualdad estructural; donde el negocio lo pide, igualdad a medida (p. ej. `KanbanColumn` compara por `optionId`, `RepositoryRef` sin distinguir mayúsculas). |
| Entities inmutables | `Task`, `LinkedPullRequest`, `TimeEntry`, `DailyPlan` | Igualdad por `id`. Cada transición devuelve una instancia nueva que arrastra sus `domainEvents`, y `clearEvents()` da la copia limpia después de publicarlos. |
| `T \| null` | Todas las entidades | Solo para ausencias que el negocio admite (`estimate: DurationMinutes \| null` significa "sin estimar", que no es lo mismo que 0 min). Los nulos correlacionados se agrupan en un VO (`GitHubLink`). |
| Factory | `TaskFactory` | `create` resuelve el id y el reloj; `reconstitute(snapshot)` valida todos los VOs y las invariantes al leer de SQLite. `TaskSnapshot` es el contrato plano (solo primitivos) entre el dominio y los adaptadores. |
| Specification | `ByIssueNumberSpec`, `ByPullRequestSpec`, `ByKanbanStatusSpec`, `UnscheduledTasksSpec`, `FitsInRemainingTimeSpec`, `OverdueOrCarriedOverSpec`… | Los compuestos `and/or/not` exponen su árbol (`left`, `right`, `inner`) para que `SqliteTaskRepository` los traduzca a `WHERE`. |
| Policy | `DailyAutoSchedulePolicy`, `TimeSyncPolicy` | Puras y deterministas. Devuelven una *propuesta* o *decisión* y nunca mutan nada. |

### Decisiones relevantes

- **El tiempo imputado no se guarda en `Task`.** Se calcula a partir de sus `TimeEntry`. Así no hay un contador desnormalizado que pueda desincronizarse, y el historial sigue siendo auditable: pausar cierra la entrada en curso y reanudar abre una nueva.
- **`TimeSyncPolicy` sube el total absoluto, nunca un incremento.** Si el Outbox reintenta un envío, el resultado en GitHub no cambia (idempotencia). Primero suma en milisegundos y redondea una sola vez al final, para que muchas sesiones cortas no pierdan minutos.
- **`DailyPlan` se identifica por `LocalDate`, no por un instante UTC.** El "hoy" es el del usuario, y lo resuelve `ClockPort.today()` en el adaptador.
- **Un único cronómetro activo.** Es una invariante que afecta a varios agregados: la aplicará el caso de uso `StartTimer` (Hito 2) y, como segunda defensa, un índice único parcial en SQLite.

## 3. Esquema SQLite (migración `0001_initial.sql`)

```mermaid
erDiagram
    github_project_configs ||--o{ project_status_options : "columnas (Status)"
    github_project_configs ||--o{ tracked_repositories : "repos"
    github_project_configs ||--o{ tasks : "items"
    tasks ||--o{ linked_pull_requests : "PRs"
    tasks ||--o{ time_entries : "sesiones"
    tasks ||--o| task_time_sync : "base y último valor subido"
    tasks ||--o| task_remote_fields : "referencia de columna y estimación"
    daily_plans ||--o{ daily_plan_items : "orden"
    tasks ||--o{ daily_plan_items : ""
    tasks ||--|| tasks_fts : "FTS5"
    sync_outbox }o--|| tasks : "aggregate_id"
    domain_events }o--|| tasks : "aggregate_id"
```

| Tabla | Agregado / propósito | Claves e invariantes en BD |
|---|---|---|
| `github_project_configs` | `GitHubProjectConfig` + `ProjectFieldMapping` + config de `TimeSyncPolicy` | Ids de los Custom Fields (Status, Estimate, Time Spent) y unidad del campo de tiempo. |
| `project_status_options` | Columnas del Kanban (`KanbanColumn`) | PK `(config_id, option_id)` y `position` para el orden. |
| `tasks` | `Task` | CHECK: los campos de la issue van todos juntos o ninguno; una columna Kanban exige `gh_project_item_id`; índice único `owner/repo/number` con `NOCASE`; `version` para concurrencia optimista; `deleted_at` como tombstone. |
| `linked_pull_requests` | `LinkedPullRequest` | PK `(task_id, node_id)` y `state` acotado a draft/open/in_review/merged/closed. |
| `tasks_fts` | Búsqueda instantánea | FTS5 contentless con `remove_diacritics` e índices de prefijo, mantenida por triggers. |
| `time_entries` | `TimeEntry` | `ended_at IS NULL` significa que el cronómetro corre. Un índice único parcial impide dos cronómetros a la vez, y una entrada `manual` siempre está cerrada. |
| `task_remote_fields` | Referencia de la reconciliación en tres vías | Columna (opción de Status) y estimación en las que GitHub y Nexus coincidían por última vez. Migración 0004. |
| `task_time_sync` | `baselineMinutes` y `lastSyncedFieldValue` de `TimeSyncPolicy` | La base (lo que tenía Time Spent en GitHub cuando Nexus empezó a seguir la issue) y el último valor escrito con éxito. Sustituye a `task_time_sync_state` desde la migración 0003. |
| `daily_plans` / `daily_plan_items` | `DailyPlan` | PK por fecha civil, capacidad entre 0 y 1440 min, items ordenados por `position`. |
| `sync_outbox` | Cola de sincronización | `idempotency_key` única. `coalesce_key` con un índice único parcial sobre `pending/failed`, de modo que las operaciones "último valor gana" se fusionan con `UPSERT`. Backoff con `next_attempt_at` y error tipado en `last_error_kind`. |
| `domain_events` | Log append-only | `seq` monotónico y `pushed_at` para el delta-sync con el servidor self-hosted (Fase 3). |
| `app_settings` | Preferencias | JSON validado. **Las credenciales nunca se guardan aquí**: van al keychain del sistema. |

**Convenciones**: los instantes se guardan como `INTEGER` (epoch ms UTC), las fechas civiles como `TEXT 'YYYY-MM-DD'` y las duraciones como `INTEGER` minutos. `NULL` equivale a `| null` en el dominio.

`tests/integration/persistence/sqlite-schema.test.ts` ejecuta la migración contra un SQLite real (`node:sqlite`) y comprueba cada una de estas restricciones.

## 4. Persistencia y casos de uso (Hito 2)

```mermaid
flowchart LR
    UI["+page.svelte"] --> DI["createDesktopNexus()"]
    DI --> UC["Casos de uso<br/>core/application"]
    UC --> REPO["Sqlite*Repository"]
    REPO --> PORT[("SqlDatabase")]
    PORT -. webview .-> TAURI["TauriSqlDatabase"] -- "invoke db_select / db_transaction" --> RUST["src-tauri/src/db.rs<br/>rusqlite (bundled)"]
    PORT -. tests .-> NODE["NodeSqliteDatabase<br/>node:sqlite"]
```

**`SqlDatabase` es un puerto de infraestructura** con dos operaciones: `select` y `transaction(statements)`. Las escrituras siempre van en lote porque el driver real está al otro lado del IPC. Rust ejecuta el lote entero en una transacción, así que un fallo nunca deja escrita la mitad. Cada sentencia puede declarar `expectChanges`, y si las filas afectadas no coinciden se deshace todo. Los repositorios lo usan para que un `update` sobre algo inexistente sea `NotFoundError` sin leer antes.

**Los eventos de dominio viajan en el mismo lote que el agregado.** Cada repositorio añade al lote un `INSERT` en `domain_events` por evento, firmado con el `device.id` de la instalación, que se genera en el primer arranque. El Outbox hacia GitHub entrará igual en el Hito 3.

**Se usa rusqlite en lugar de `tauri-plugin-sql`.** El plugin usa un pool de sqlx y no garantiza que un `BEGIN` y su `COMMIT`, enviados como llamadas separadas, caigan en la misma conexión. La feature `bundled` además asegura en todas las plataformas un SQLite con FTS5 y `contentless_delete`. Las migraciones se compilan dentro del binario (`include_str!`), `PRAGMA user_version` cuenta las aplicadas y un test de Rust falla si en la carpeta hay un `.sql` sin registrar en `MIGRATIONS`.

**Traducción de specs a SQL** (`task-spec-sql.ts`). Cada spec se traduce a una condición sobre `tasks` marcada como exacta o como superconjunto. Las de issue, PR, repositorio, estado, columna por id y lista de ids son exactas. `TitleContainsSpec` y `ByKanbanColumnNameSpec` ignoran tildes, cosa que no hacen ni `LIKE` ni `NOCASE`, así que se traducen a `1 = 1` y el repositorio termina de filtrar en memoria. `AND` y `OR` admiten superconjuntos, pero `NOT` solo se traduce si su operando es exacto.

**Casos de uso.** Cada caso de uso es una clase con sus dependencias en el constructor y un `execute` que devuelve `AsyncResult` con la unión exacta de sus errores. La UI solo recibe el objeto que devuelve `createNexus`, que contiene casos de uso y ningún repositorio.

| Módulo | Casos de uso | Reglas que aplican |
|---|---|---|
| `tasks/` | `CreateTask`, `EditTask`, `CompleteTask`, `ReopenTask`, `SearchTasks` | Una edición sin cambios no escribe. Completar para el cronómetro de esa tarea. |
| `timetracking/` | `StartTimer`, `StopTimer`, `LogManualTime` | Un único cronómetro: arrancar otro para el anterior en el mismo instante. No se cronometran tareas completadas. |
| `planning/` | `ScheduleTasks`, `UnscheduleTask`, `ReorderPlannedTask`, `ChangeDailyCapacity`, `GetDayView`, `ProposeAutoSchedule` | `date: null` es hoy. Un día sin plan se abre con la capacidad por defecto y solo se guarda cuando cambia. La auto-planificación propone y `ScheduleTasks` acepta. |

`StartTimer` escribe en dos agregados sin una transacción común. Si fallara la segunda escritura, el estado resultante (cronómetro anterior parado y ninguno en marcha) es coherente, y el índice único de SQLite impide el caso contrario.

### Sincronizar un Project (Hito 3)

`SyncGitHubProject` descarga, sube la columna y la estimación cambiadas en Nexus y, por último, el tiempo imputado. `SyncAllGitHubProjects` lo repite para cada Project al arrancar la app, cada 10 minutos y tras cada cambio local. Nunca hay dos sincronizaciones a la vez.

Nada de esto pasa por `sync_outbox`. Todo lo que se sube se puede recalcular desde el estado local, así que no hay cola que se pueda quedar a medias. Si GitHub falla, lo pendiente sigue pendiente y la siguiente sincronización lo reintenta.

- **Tiempo imputado:** `TimeSyncPolicy` escribe siempre el total absoluto (base de GitHub + tiempo de Nexus), y basta compararlo con el último valor subido.
- **Columna y estimación:** se reconcilian en tres vías contra `task_remote_fields`, lo último en lo que coincidían GitHub y Nexus. Al descargar, si GitHub ha cambiado respecto a esa referencia, gana GitHub. Si no, se conserva el valor local, y la subida escribe en GitHub lo que difiere de la referencia y después la mueve. Cada campo se resuelve por separado.

```mermaid
sequenceDiagram
    participant UI
    participant S as SyncGitHubProject
    participant DB as SQLite
    participant GH as GitHub GraphQL
    UI->>S: Sincronizar(Project)
    S->>GH: ProjectItems (paginado)
    S->>DB: crear / actualizar / quitar (tombstone) / restaurar tareas según el filtro
    S->>DB: columna y estimación en tres vías contra task_remote_fields
    S->>DB: base de tiempo de cada tarea nueva = Time Spent actual en GitHub
    S->>GH: columna / estimación cambiadas en Nexus
    S->>DB: task_remote_fields = lo subido
    loop cada tarea del Project con base
        S->>DB: time_entries + task_time_sync
        alt TimeSyncPolicy decide push
            S->>GH: updateProjectV2ItemFieldValue(base + tiempo de Nexus, redondeado)
            S->>DB: task_time_sync.last_synced_value = valor
        end
    end
    S-->>UI: nuevas · actualizadas · quitadas · tiempo subido
```
