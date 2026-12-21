import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { TaskId } from '../task/task-id';
import type { Instant } from '../../shared/time';
import type { TimeEntry } from './time-entry';
import type { TimeEntryId } from './time-entry-id';

export interface TimeEntryRepository {
	create(entry: TimeEntry): AsyncResult<void, StorageError>;
	update(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError>;
	findById(id: TimeEntryId): AsyncResult<TimeEntry | null, StorageError>;
	/** The entry with the running timer, if any (at most one in the whole app). */
	findRunning(): AsyncResult<TimeEntry | null, StorageError>;
	findByTask(taskId: TaskId): AsyncResult<readonly TimeEntry[], StorageError>;
	/** Entries of several tasks in one read, keyed by task id (tasks with none are absent). */
	findByTasks(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, readonly TimeEntry[]>, StorageError>;
	/** Milliseconds logged per task that has time (a running timer counts up to `now`). */
	sumByTask(now: Instant): AsyncResult<ReadonlyMap<string, number>, StorageError>;
	/** The last finished entry (latest `ended_at`), for resuming after a pause. */
	findLatestStopped(): AsyncResult<TimeEntry | null, StorageError>;
	/** Stores the deleted entry (the instance from `remove()`) as a tombstone. */
	remove(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError>;
}
