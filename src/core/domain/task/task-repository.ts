import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { Specification } from '../../shared/specification';
import type { Instant } from '../../shared/time';
import type { GitHubIssueId } from './github-refs';
import type { Task } from './task';
import type { TaskId } from './task-id';

/**
 * Task persistence port, in domain entities only. `create` and `update`
 * are explicit: updating a missing task is a `NotFoundError`, never a
 * silent insert.
 */
export interface TaskRepository {
	create(task: Task): AsyncResult<void, StorageError>;
	update(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/**
	 * `update` only if nobody changed the task since it was read (its
	 * `updatedAt` is still `readAt`). Otherwise returns `false` without
	 * writing: the background sync uses it so it doesn't overwrite a change the
	 * user makes meanwhile.
	 */
	updateIfUnchanged(task: Task, readAt: Instant): AsyncResult<boolean, StorageError>;
	findById(id: TaskId): AsyncResult<Task | null, StorageError>;
	findByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError>;
	/** Stores the removed task (the instance from `remove()`) as a tombstone: every other method then treats it as missing. */
	remove(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/** The task for that issue removed with `remove`, or `null`. */
	findRemovedByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError>;
	/** Brings back a removed task (the instance from `restore()`), with its changes. */
	restore(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/** The SQLite adapter translates the specs it knows into SQL and filters the rest in memory. */
	findMatching(spec: Specification<Task>): AsyncResult<readonly Task[], StorageError>;
}
