import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { Instant } from '#core/shared/time';
import type { GitHubAccount, GitHubConnectionStore } from '#core/application/ports/github-connection-store';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const KEY = 'github.account';

/** Connected GitHub account in `app_settings` (without the token, which lives in the keychain). */
export class SqliteGitHubConnectionStore implements GitHubConnectionStore {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async load(): AsyncResult<GitHubAccount | null, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [KEY]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok(null);
		const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : null;
		const { login, name, connectedAt } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
		if (typeof login !== 'string' || (name !== null && typeof name !== 'string') || typeof connectedAt !== 'number') {
			return err(new StorageError(`invalid setting ${KEY}`));
		}
		return Instant.fromEpochMs(connectedAt)
			.mapErr((e) => new StorageError(`invalid setting ${KEY}: ${e.message}`))
			.map((at) => ({ login, name, connectedAt: at }));
	}

	async save(account: GitHubAccount): AsyncResult<void, StorageError> {
		const value = JSON.stringify({ login: account.login, name: account.name, connectedAt: account.connectedAt.epochMs });
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [KEY, value, this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => new StorageError(e.message));
	}

	async clear(): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([{ sql: 'DELETE FROM app_settings WHERE key = ?', params: [KEY] }]);
		return result.mapErr((e) => new StorageError(e.message));
	}
}
