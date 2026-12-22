import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import type { ProjectIteration, ProjectIterationsStore } from '#core/application/ports/project-iterations';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const KEY = 'github.iterations';

/**
 * Iterations as a JSON object in `app_settings`, by project configuration id.
 * It is a copy that every pull refreshes, so it has no table of its own, and an
 * unreadable value counts as empty: the next pull writes it again.
 */
export class SqliteProjectIterations implements ProjectIterationsStore {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async all(): AsyncResult<ReadonlyMap<string, readonly ProjectIteration[]>, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [KEY]);
		return rows.map((r) => parse(r[0]?.['value']));
	}

	async replace(configId: string, iterations: readonly ProjectIteration[]): AsyncResult<void, StorageError> {
		const stored = await this.all();
		if (stored.isErr()) return err(stored.error);
		if (JSON.stringify(stored.value.get(configId) ?? []) === JSON.stringify(iterations)) return ok(undefined);
		const next = Object.fromEntries([...stored.value, [configId, iterations]]);
		const saved = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [KEY, JSON.stringify(next), this.clock.now().epochMs]
			}
		]);
		return saved.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}

function parse(raw: unknown): ReadonlyMap<string, readonly ProjectIteration[]> {
	if (typeof raw !== 'string') return new Map();
	try {
		const value: unknown = JSON.parse(raw);
		if (typeof value !== 'object' || value === null) return new Map();
		return new Map(Object.entries(value).map(([id, list]) => [id, Array.isArray(list) ? list.filter(isIteration) : []]));
	} catch {
		console.warn(`unreadable setting ${KEY}: the next pull writes it again`);
		return new Map();
	}
}

function isIteration(value: unknown): value is ProjectIteration {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	return typeof v['fieldName'] === 'string' && typeof v['title'] === 'string' && typeof v['startDate'] === 'string' && Number.isInteger(v['days']);
}
