import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';

/** Connected account, remembered so it can be shown without asking GitHub on every start. */
export interface GitHubAccount {
	readonly login: string;
	readonly name: string | null;
	readonly connectedAt: Instant;
}

export interface GitHubConnectionStore {
	load(): AsyncResult<GitHubAccount | null, StorageError>;
	save(account: GitHubAccount): AsyncResult<void, StorageError>;
	clear(): AsyncResult<void, StorageError>;
}
