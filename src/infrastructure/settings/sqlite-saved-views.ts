import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { INBOX_LAYOUTS, type SavedView, type SavedViewsPort } from '#core/application/ports/saved-views';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const KEY = 'ui.saved_views';

/** Vistas guardadas como una lista JSON en `app_settings`. */
export class SqliteSavedViews implements SavedViewsPort {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async list(): AsyncResult<readonly SavedView[], StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [KEY]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok([]);
		const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : null;
		if (!Array.isArray(parsed) || !parsed.every(isSavedView)) return err(new StorageError(`invalid setting ${KEY}`));
		return ok(parsed);
	}

	async saveAll(views: readonly SavedView[]): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [KEY, JSON.stringify(views), this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}

function isSavedView(value: unknown): value is SavedView {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	return (
		typeof v['id'] === 'string' &&
		typeof v['name'] === 'string' &&
		typeof v['query'] === 'string' &&
		INBOX_LAYOUTS.some((l) => l === v['layout'])
	);
}
