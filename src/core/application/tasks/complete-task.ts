import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { TaskAlreadyCompletedError, TaskNotCompletedError } from '../../domain/task/errors';
import type { KanbanColumn } from '../../domain/task/kanban-column';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import type { TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import { loadTask } from '../loaders';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { moveByWorkflow } from './workflow';

/**
 * Marks the task done. A running timer on it is stopped first, so tracked
 * time doesn't keep running on a closed task. If its project's workflow
 * says so, the task moves to that column; the next sync uploads it.
 */
export class CompleteTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly clock: ClockPort,
		private readonly configs: GitHubProjectConfigRepository
	) {}

	async execute(
		taskId: string
	): AsyncResult<Task, ValidationError | StorageError | NotFoundError | TaskAlreadyCompletedError | TimeEntryAlreadyStoppedError> {
		const loaded = await loadTask(this.tasks, taskId);
		if (loaded.isErr()) return err(loaded.error);
		const now = this.clock.now();
		// Project workflow: completing moves it to its column (e.g. «Tech validation»).
		const moved = await moveByWorkflow(loaded.value, 'complete', this.configs, now);
		if (moved.isErr()) return err(moved.error);
		const completed = moved.value.complete(now);
		if (completed.isErr()) return err(completed.error);

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		if (running.value !== null && running.value.taskId.equals(completed.value.id)) {
			const stopped = running.value.stop(now);
			if (stopped.isErr()) return err(stopped.error);
			const savedEntry = await this.timeEntries.update(stopped.value);
			if (savedEntry.isErr()) return err(savedEntry.error);
		}

		const saved = await this.tasks.update(completed.value);
		return saved.isErr() ? err(saved.error) : ok(completed.value.clearEvents());
	}
}

type ReopenError = ValidationError | StorageError | NotFoundError | TaskNotCompletedError;

/**
 * Reopens a completed task. If its project's workflow says so, the task moves
 * to that column (e.g. In Progress); the next sync uploads it.
 */
export class ReopenTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly clock: ClockPort,
		private readonly configs: GitHubProjectConfigRepository
	) {}

	async execute(taskId: string): AsyncResult<Task, ReopenError> {
		const loaded = await loadTask(this.tasks, taskId);
		if (loaded.isErr()) return err(loaded.error);
		const now = this.clock.now();
		const reopened = loaded.value.reopen(now);
		if (reopened.isErr()) return err(reopened.error);
		const moved = await moveByWorkflow(reopened.value, 'reopen', this.configs, now);
		if (moved.isErr()) return err(moved.error);
		const saved = await this.tasks.update(moved.value);
		return saved.isErr() ? err(saved.error) : ok(moved.value.clearEvents());
	}
}

/**
 * Undoes completing a task: reopens it in the column it was in before
 * (`null` if it had none), whatever the project's workflow says.
 */
export class UndoTaskCompletion {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly clock: ClockPort
	) {}

	async execute(taskId: string, previousColumn: KanbanColumn | null): AsyncResult<Task, ReopenError> {
		const loaded = await loadTask(this.tasks, taskId);
		if (loaded.isErr()) return err(loaded.error);
		const now = this.clock.now();
		const reopened = loaded.value.reopen(now);
		if (reopened.isErr()) return err(reopened.error);
		// Without a project there is no column to go back to: the task stays as it is.
		const restored = previousColumn === null ? reopened.value : reopened.value.moveToColumn(previousColumn, now).unwrapOr(reopened.value);
		const saved = await this.tasks.update(restored);
		return saved.isErr() ? err(saved.error) : ok(restored.clearEvents());
	}
}
