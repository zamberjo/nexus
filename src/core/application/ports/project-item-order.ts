import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/**
 * Manual card order in the GitHub Project (item ids, top to bottom), as of
 * the last pull. The Kanban uses it to sort like GitHub.
 */
export interface ProjectItemOrderStore {
	/** Empty if not pulled yet. */
	load(configId: string): AsyncResult<readonly string[], StorageError>;
	save(configId: string, itemIds: readonly string[]): AsyncResult<void, StorageError>;
}
