import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { SyncScope } from '../../domain/project/sync-scope';

export interface SyncScopeStore {
	/** `SyncScope.EVERYTHING` if the user never limited it. */
	load(): AsyncResult<SyncScope, StorageError>;
	save(scope: SyncScope): AsyncResult<void, StorageError>;
}
