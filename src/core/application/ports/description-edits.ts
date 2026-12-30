import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { TaskId } from '../../domain/task/task-id';

export interface DescriptionEdit {
	readonly taskId: string;
	/** `null`: never edited. */
	readonly editedAtEpochMs: number | null;
	/** `null`: GitHub doesn't say who (e.g. a deleted account). */
	readonly editor: string | null;
	readonly unread: boolean;
}

/** Last known edit of the description of each task's issue, and whether the user has seen it. */
export interface DescriptionEditsStore {
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, DescriptionEdit>, StorageError>;
	save(edits: readonly DescriptionEdit[]): AsyncResult<void, StorageError>;
	/** Those of tasks still in Nexus. */
	unread(): AsyncResult<readonly DescriptionEdit[], StorageError>;
	markSeen(taskId: TaskId): AsyncResult<void, StorageError>;
}
