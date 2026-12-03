import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { TaskAlreadyCompletedError, TaskNotCompletedError } from '../../domain/task/errors';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import type { TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import { loadTask } from '../loaders';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { moveByWorkflow } from './workflow';

/**
 * Marca la tarea como hecha. Si su cronómetro estaba en marcha lo para antes,
 * para que el tiempo imputado no siga corriendo sobre una tarea cerrada. Si
 * el flujo de trabajo de su Project lo pide, la pasa a esa columna; la
 * siguiente sincronización lo sube a GitHub.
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
		// Flujo de trabajo del Project: completar la pasa a su columna (p. ej. «Tech validation»).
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

export class ReopenTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly clock: ClockPort
	) {}

	async execute(taskId: string): AsyncResult<Task, ValidationError | StorageError | NotFoundError | TaskNotCompletedError> {
		const loaded = await loadTask(this.tasks, taskId);
		if (loaded.isErr()) return err(loaded.error);
		const reopened = loaded.value.reopen(this.clock.now());
		if (reopened.isErr()) return err(reopened.error);
		const saved = await this.tasks.update(reopened.value);
		return saved.isErr() ? err(saved.error) : ok(reopened.value.clearEvents());
	}
}
