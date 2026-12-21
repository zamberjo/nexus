import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../../domain/task/task-id';

/** Upload state of a task's tracked time to its custom field. */
export interface TimeSyncState {
	/** Minutes the field held when Nexus started tracking the issue. */
	readonly baselineMinutes: number;
	/** Last value written successfully; `null` if Nexus hasn't uploaded anything yet. */
	readonly lastSyncedFieldValue: number | null;
}

export interface TimeSyncStateStore {
	/** State of every task that has one, by task id. */
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, TimeSyncState>, StorageError>;
	/** Records the baseline if the task has no state yet; otherwise does nothing. */
	recordBaseline(taskId: TaskId, minutes: number): AsyncResult<void, StorageError>;
	recordPushed(taskId: TaskId, fieldValue: number, minutes: number, at: Instant): AsyncResult<void, StorageError>;
}
