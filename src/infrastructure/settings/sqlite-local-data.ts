import type { AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { LocalDataPort } from '#core/application/ports/local-data';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

/**
 * Tablas que se vacían al borrar todo, de hijas a padres. Una tabla nueva
 * tiene que añadirse aquí: un test compara esta lista con el esquema.
 * `tasks_fts` se vacía sola con los triggers de `tasks`.
 */
export const WIPED_TABLES = [
	'daily_plan_items',
	'daily_plans',
	'time_entries',
	'task_time_sync',
	'task_remote_fields',
	'linked_pull_requests',
	'tasks',
	'project_status_options',
	'github_project_item_order',
	'github_project_configs',
	'tracked_repositories',
	'sync_outbox',
	'github_inbox_snapshot',
	'github_inbox_triage',
	'github_followed_repositories',
	'github_saved_searches',
	'domain_events'
] as const;

/** Ajustes que pone la migración inicial: se dejan con su valor de fábrica. */
const SEEDED_SETTINGS: readonly [string, string][] = [
	['planning.default_capacity_minutes', '360'],
	['planning.auto_schedule', '{"preferredColumns":["In Progress","Todo"],"excludedColumns":["Done"],"unestimatedFallbackMinutes":null}']
];

/** Vacía la base de datos SQLite en un único lote, sin tocar el esquema ni las migraciones. */
export class SqliteLocalData implements LocalDataPort {
	constructor(private readonly db: SqlDatabase) {}

	async wipe(): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			...WIPED_TABLES.map((table) => ({ sql: `DELETE FROM ${table}`, params: [] })),
			{ sql: 'DELETE FROM app_settings', params: [] },
			...SEEDED_SETTINGS.map(([key, value]) => ({
				sql: 'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, 0)',
				params: [key, value]
			}))
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
