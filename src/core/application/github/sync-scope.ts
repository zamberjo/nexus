import { err, ok, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import { SyncScope } from '../../domain/project/sync-scope';
import type { GitHubPort } from '../ports/github';
import type { InboxSnapshotStore } from '../ports/github-inbox';
import type { SyncScopeStore } from '../ports/sync-scope';

export class GetSyncScope {
	constructor(private readonly scopes: SyncScopeStore) {}

	execute(): AsyncResult<SyncScope, StorageError> {
		return this.scopes.load();
	}
}

/** Takes effect on the stored Inbox at once, and on the tasks with the next sync. */
export class ChangeSyncScope {
	constructor(private readonly scopes: SyncScopeStore) {}

	async execute(entries: readonly string[]): AsyncResult<SyncScope, ValidationError | StorageError> {
		const scope = SyncScope.of(entries);
		if (scope.isErr()) return err(scope.error);
		const saved = await this.scopes.save(scope.value);
		return saved.isErr() ? err(saved.error) : ok(scope.value);
	}
}

/**
 * Owners to offer: the user, their organizations and whoever has something in
 * the Inbox. If GitHub doesn't list the organizations (offline, or a token
 * without `read:org`), the rest is still useful.
 */
export class SuggestScopeOwners {
	constructor(
		private readonly github: GitHubPort,
		private readonly snapshots: InboxSnapshotStore
	) {}

	async execute(): AsyncResult<readonly string[], StorageError> {
		const [own, snapshot] = await Promise.all([this.github.viewerOwners(), this.snapshots.load()]);
		if (snapshot.isErr()) return err(snapshot.error);
		const active = (snapshot.value?.items ?? []).map((i) => i.repository.split('/')[0]!).sort((a, b) => a.localeCompare(b));
		const seen = new Set<string>();
		return ok([...own.unwrapOr([]), ...active].filter((login) => !seen.has(login.toLowerCase()) && seen.add(login.toLowerCase())));
	}
}
