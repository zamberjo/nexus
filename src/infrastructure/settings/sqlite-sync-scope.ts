import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { SyncScope } from '#core/domain/project/sync-scope';
import type { SyncScopeStore } from '#core/application/ports/sync-scope';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const KEY = 'github.sync_scope';

/**
 * Sync scope in `app_settings`, as a JSON list. An unreadable value is an
 * error, not "everything": that would bring what the user left out.
 */
export class SqliteSyncScope implements SyncScopeStore {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async load(): AsyncResult<SyncScope, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [KEY]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok(SyncScope.EVERYTHING);
		try {
			const entries: unknown = JSON.parse(String(raw));
			if (Array.isArray(entries) && entries.every((e) => typeof e === 'string')) return SyncScope.of(entries).mapErr((e) => new StorageError(`invalid setting ${KEY}: ${e.message}`));
		} catch {
			// Reported below, like any other unexpected shape.
		}
		return err(new StorageError(`invalid setting ${KEY}`));
	}

	async save(scope: SyncScope): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [KEY, JSON.stringify(scope.entries), this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
