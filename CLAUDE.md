# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es Nexus

Nexus es un planificador diario y time-tracker de escritorio, local-first y pensado para el teclado, que se integra con GitHub (Issues, Pull Requests y Projects v2). Usa Tauri v2 (Rust), SvelteKit con Svelte 5 en modo runes, TypeScript estricto, Tailwind 4 y SQLite. No tiene backend. Más adelante habrá un servidor de sincronización self-hosted, una Web App y apps móviles que reutilizarán el mismo `src/core` (Fase 3). Por eso el núcleo no puede depender de nada específico de la plataforma.

Estado: Hito 1 cerrado (núcleo de dominio y esquema SQLite). Siguen el Hito 2 (repositorios SQLite, casos de uso y Composition Root), el Hito 3 (adaptador GraphQL de GitHub y worker del Outbox) y el Hito 4 (UI: Command Palette, vista Hoy, Kanban y cronómetro). El roadmap y las fases posteriores al MVP están en `README.md`. Las decisiones de diseño y el porqué de cada tabla, en `docs/architecture.md`.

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
cd src-tauri && cargo check                 # compilar solo el shell Rust
```

Antes de dar algo por terminado, ejecuta `pnpm check && pnpm test`. Los tests de integración usan `node:sqlite`, así que hace falta Node 22.13 o superior.

## Arquitectura

Es hexagonal con DDD táctico, y la regla de dependencia se comprueba automáticamente:

- `src/core/` es TypeScript puro y solo puede tener imports relativos. `tests/unit/architecture.test.ts` falla si el core importa un paquete, Svelte, Tauri o `node:*`, o si `domain/` importa de `application/`. Además, `tsconfig.core.json` compila con `lib: ES2023` y `types: []`, de modo que `window`, `crypto` o `process` no compilan. El reloj y los ids entran por `ClockPort` e `IdGeneratorPort` (`src/core/shared/`).
- Los puertos de repositorio están junto a su agregado (`domain/task/task-repository.ts`, `domain/timetracking/…`, `domain/planning/…`). Los puertos de servicios externos (`GitHubProjectPort`, `SecureCredentialPort`, `EventBusPort`) irán en `core/application/ports/`.
- Las implementaciones concretas van en `src/infrastructure/`, y el cableado en `src/infrastructure/di/`, con inyección por constructor y sin service locator. `src/ui/` y `src/routes/` solo hablan con commands y queries de `core/application`.
- SvelteKit funciona como SPA para Tauri: `ssr = false` en `src/routes/+layout.ts` y `adapter-static` con `fallback: 'index.html'`. La configuración de SvelteKit está en `vite.config.ts`, porque no existe `svelte.config.js`.
- Alias: `#core/*` apunta a `src/core/*.ts` y `#lib/*` a `src/lib/*` (subpath imports en `package.json`). Úsalos en tests y UI, nunca dentro de `src/core`.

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

El esquema está en `src/infrastructure/persistence/sqlite/migrations/0001_initial.sql` y `tests/integration/sqlite-schema.test.ts` lo prueba contra SQLite real. El esquema replica invariantes del dominio con CHECKs e índices únicos parciales (por ejemplo, un solo cronómetro activo o columna de Kanban solo si la issue está en un Project). Si cambias una invariante, cámbiala en los dos sitios y añade un test en cada lado.

Otras reglas del esquema:

- Las migraciones existentes no se editan. Cada cambio va en una migración nueva numerada.
- La tabla `tasks_fts` es FTS5 contentless con `contentless_delete`, lo que exige SQLite 3.43 o superior.
- `sync_outbox` fusiona las operaciones de "último valor gana" mediante `coalesce_key` y `UPSERT`.
- `PRAGMA foreign_keys = ON` lo activa el adaptador en cada conexión.
- Las credenciales de GitHub van al keychain del sistema y nunca a SQLite.

### Tests

Los tests están en `tests/unit/core/<módulo>/` y `tests/integration/`. Se agrupan con `describe` por regla de negocio, y los nombres de `describe` e `it` están en español y describen el flujo. Los helpers están en `tests/support/fixtures.ts`: `unwrap`/`unwrapErr`, `at()`, `day()`, `FixedClock`, `SequentialIds` y `aTask(overrides)`, que reconstituye una tarea válida a partir de un snapshot. No se testea que la inmutabilidad "funcione": se testea la transición, es decir, qué estado produce y cuándo falla.

## Commits y versionado

- El título del commit sigue Conventional Commits (commitizen, `cz_conventional_commits`) y va en inglés: `feat(core): …`, `fix(planning): …`, `build(tauri): …`, `docs: …`, `test: …`, `chore: …`. Valídalo con `cz check --message "<título>"` o `cz check --rev-range <rango>`.
- El cuerpo del commit va en español y con el estilo de la skill `/humano`: prosa directa, qué cambia y por qué, con datos concretos, sin relleno, sin listas decorativas y sin resumen final.
- Los commits van directamente a `main`, en pasos pequeños que cuenten la historia del desarrollo. Cada commit debe pasar `pnpm check && pnpm test`.
- La configuración de commitizen está en `.cz.toml`. La versión sale de `package.json` y `cz bump` la propaga a `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`, con tags `vX.Y.Z` y CHANGELOG incremental. Las versiones las publica el mantenedor a mano: no ejecutes `cz bump`, no crees tags y no toques la versión si no te lo pide.

## Decisiones pendientes

- La licencia del proyecto está sin decidir. `Cargo.toml` tiene `license = ""` y `package.json` no tiene el campo. No añadas un `LICENSE` ni rellenes esos campos hasta que el mantenedor lo decida.
- `tauri-plugin-sql` aún no está registrado en `src-tauri/src/lib.rs`. Se cablea en el Hito 2 junto con la migración inicial.
