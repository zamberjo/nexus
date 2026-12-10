import { combineAll, err, ok, type AsyncResult } from '#core/shared/result';
import { NotFoundError, StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import {
	FOLLOW_LEVELS,
	type FollowLevel,
	type FollowedRepositoriesRepository,
	type FollowedRepository,
	type InboxSnapshot,
	type InboxSnapshotStore,
	type InboxTriage,
	type InboxTriageRepository,
	type SavedSearch,
	type SavedSearchesRepository
} from '#core/application/ports/github-inbox';
import type { InboxItem } from '#core/application/github-inbox/inbox-items';
import { readRow } from '../persistence/sqlite/row-reader';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const storage = (e: { kind: string; message: string }) => (e.kind === 'StorageError' ? (e as StorageError) : new StorageError(e.message));

/** Copia del Inbox en `github_inbox_snapshot` (una sola fila). */
export class SqliteInboxSnapshotStore implements InboxSnapshotStore {
	constructor(private readonly db: SqlDatabase) {}

	async load(): AsyncResult<InboxSnapshot | null, StorageError> {
		const rows = await this.db.select('SELECT fetched_at, items, notifications_available FROM github_inbox_snapshot WHERE id = 1', []);
		if (rows.isErr()) return err(rows.error);
		const row = rows.value[0];
		if (row === undefined) return ok(null);
		const read = readRow('github_inbox_snapshot', row, (r) => ({ fetchedAt: r.int('fetched_at'), items: r.text('items'), notifications: r.int('notifications_available') }));
		if (read.isErr()) return err(read.error);
		const items: unknown = JSON.parse(read.value.items);
		if (!Array.isArray(items)) return err(new StorageError('corrupt row in github_inbox_snapshot: items is not a list'));
		return ok({ fetchedAtEpochMs: read.value.fetchedAt, items: items as InboxItem[], notificationsAvailable: read.value.notifications === 1 });
	}

	async save(snapshot: InboxSnapshot): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO github_inbox_snapshot (id, fetched_at, items, notifications_available) VALUES (1, ?, ?, ?)
				      ON CONFLICT (id) DO UPDATE SET fetched_at = excluded.fetched_at, items = excluded.items, notifications_available = excluded.notifications_available`,
				params: [snapshot.fetchedAtEpochMs, JSON.stringify(snapshot.items), snapshot.notificationsAvailable ? 1 : 0]
			}
		]);
		return result.mapErr(storage);
	}
}

/** Triaje de cada elemento en `github_inbox_triage`. */
export class SqliteInboxTriageRepository implements InboxTriageRepository {
	constructor(private readonly db: SqlDatabase) {}

	async all(): AsyncResult<readonly InboxTriage[], StorageError> {
		const rows = await this.db.select('SELECT * FROM github_inbox_triage', []);
		if (rows.isErr()) return err(rows.error);
		return combineAll(
			rows.value.map((row) =>
				readRow('github_inbox_triage', row, (r) => {
					const pending = r.textOrNull('remote_pending');
					return {
						key: r.text('item_key'),
						doneAtVersion: r.intOrNull('done_at_version'),
						doneAtEpochMs: r.intOrNull('done_at'),
						snoozedUntilEpochMs: r.intOrNull('snoozed_until'),
						muted: r.int('muted') === 1,
						readVersion: r.intOrNull('read_version'),
						remotePending: pending === 'done' || pending === 'mute' ? pending : null
					};
				})
			)
		);
	}

	async save(t: InboxTriage): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO github_inbox_triage (item_key, done_at_version, done_at, snoozed_until, muted, read_version, remote_pending)
				      VALUES (?, ?, ?, ?, ?, ?, ?)
				      ON CONFLICT (item_key) DO UPDATE SET done_at_version = excluded.done_at_version, done_at = excluded.done_at,
				        snoozed_until = excluded.snoozed_until, muted = excluded.muted, read_version = excluded.read_version, remote_pending = excluded.remote_pending`,
				params: [t.key, t.doneAtVersion, t.doneAtEpochMs, t.snoozedUntilEpochMs, t.muted ? 1 : 0, t.readVersion, t.remotePending]
			}
		]);
		return result.mapErr(storage);
	}
}

/** Repos seguidos en `github_followed_repositories`, por nombre. */
export class SqliteFollowedRepositories implements FollowedRepositoriesRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async all(): AsyncResult<readonly FollowedRepository[], StorageError> {
		const rows = await this.db.select('SELECT repository, level FROM github_followed_repositories ORDER BY repository COLLATE NOCASE', []);
		if (rows.isErr()) return err(rows.error);
		return combineAll(
			rows.value.map((row) =>
				readRow('github_followed_repositories', row, (r) => {
					const level = r.text('level');
					return { repository: r.text('repository'), level: (FOLLOW_LEVELS.includes(level as FollowLevel) ? level : 'silent') as FollowLevel };
				})
			)
		);
	}

	async follow(f: FollowedRepository): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO github_followed_repositories (repository, level, created_at) VALUES (?, ?, ?)
				      ON CONFLICT (repository) DO UPDATE SET level = excluded.level`,
				params: [f.repository, f.level, this.clock.now().epochMs]
			}
		]);
		return result.mapErr(storage);
	}

	async unfollow(repository: string): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([{ sql: 'DELETE FROM github_followed_repositories WHERE repository = ?', params: [repository] }]);
		return result.mapErr(storage);
	}
}

/** Búsquedas guardadas en `github_saved_searches`, en el orden en que se crearon. */
export class SqliteSavedSearches implements SavedSearchesRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async all(): AsyncResult<readonly SavedSearch[], StorageError> {
		const rows = await this.db.select('SELECT id, name, query FROM github_saved_searches ORDER BY created_at, rowid', []);
		if (rows.isErr()) return err(rows.error);
		return combineAll(rows.value.map((row) => readRow('github_saved_searches', row, (r) => ({ id: r.text('id'), name: r.text('name'), query: r.text('query') }))));
	}

	async create(s: SavedSearch): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{ sql: 'INSERT INTO github_saved_searches (id, name, query, created_at) VALUES (?, ?, ?, ?)', params: [s.id, s.name, s.query, this.clock.now().epochMs] }
		]);
		return result.mapErr(storage);
	}

	async update(s: SavedSearch): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([{ sql: 'UPDATE github_saved_searches SET name = ?, query = ? WHERE id = ?', params: [s.name, s.query, s.id], expectChanges: 1 }]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? (e as StorageError) : new NotFoundError('SavedSearch', s.id)));
	}

	async remove(id: string): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([{ sql: 'DELETE FROM github_saved_searches WHERE id = ?', params: [id] }]);
		return result.mapErr(storage);
	}
}
