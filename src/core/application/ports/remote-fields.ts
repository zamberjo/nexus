import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../../domain/task/task-id';

/** Column, estimate and issue state GitHub and Nexus last agreed on for a task. */
export interface RemoteFields {
	readonly statusOptionId: string | null;
	readonly estimateMinutes: number | null;
	/** Whether the issue was closed. `null`: unknown (references stored before this was recorded). */
	readonly issueClosed: boolean | null;
	/** Option of the Project priority field; `null` if unset or the Project has no priority field. */
	readonly priorityOptionId: string | null;
}

export interface RemoteFieldsStore {
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, RemoteFields>, StorageError>;
	save(taskId: TaskId, fields: RemoteFields, at: Instant): AsyncResult<void, StorageError>;
}
