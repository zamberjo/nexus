import type { AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { LocalDataPort } from '#core/application/ports/local-data';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

/**
 * Tables emptied when wiping everything, children before parents. A new table
 * must be added here: a test compares this list with the schema. `tasks_fts`
 * empties itself through the `tasks` triggers.
 */
export const WIPED_TABLES = [
	'daily_plan_items',
	'daily_plans',
	'fixed_blocks',
	'time_entries',
	'task_time_sync',
	'task_remote_fields',
	'linked_pull_requests',
	'description_edits',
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

/** Settings seeded by the initial migration: they are reset to those defaults. */
const SEEDED_SETTINGS: readonly [string, string][] = [
	['planning.default_capacity_minutes', '360'],
	['planning.auto_schedule', '{"preferredColumns":["In Progress","Todo"],"excludedColumns":["Done"],"unestimatedFallbackMinutes":null}']
];

/** Empties the SQLite database in a single batch, without touching the schema or the migrations. */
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
