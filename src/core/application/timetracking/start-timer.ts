import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { TaskAlreadyCompletedError } from '../../domain/task/errors';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import { TimeEntry } from '../../domain/timetracking/time-entry';
import { TimeEntryId } from '../../domain/timetracking/time-entry-id';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { TimerAlreadyRunningError } from '../errors';
import { loadTask } from '../loaders';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { moveByWorkflow } from '../tasks/workflow';

export interface StartTimerInput {
	readonly taskId: string;
	readonly note: string | null;
}

export interface StartTimerOutput {
	readonly started: TimeEntry;
	/** Another task's timer, stopped to start this one; `null` if there was none. */
	readonly stopped: TimeEntry | null;
}

export type StartTimerError =
	| ValidationError
	| StorageError
	| NotFoundError
	| TaskAlreadyCompletedError
	| TimerAlreadyRunningError
	| TimeEntryAlreadyStoppedError;

/**
 * Starts a task's timer. Only one timer can run in the whole app: if another
 * task's was running, it stops at the same instant. If the project's workflow
 * says so, the task moves to the «in progress» column.
 *
 * These are two writes on different aggregates. If the second failed, the
 * resulting state (previous timer stopped, none running) is consistent, and
 * the SQLite unique index rules out the opposite case.
 */
export class StartTimer {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly ids: IdGeneratorPort,
		private readonly clock: ClockPort,
		private readonly configs: GitHubProjectConfigRepository
	) {}

	async execute(input: StartTimerInput): AsyncResult<StartTimerOutput, StartTimerError> {
		const task = await loadTask(this.tasks, input.taskId);
		if (task.isErr()) return err(task.error);
		if (task.value.isCompleted) return err(new TaskAlreadyCompletedError(task.value.id.value));

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		if (running.value?.taskId.equals(task.value.id)) return err(new TimerAlreadyRunningError(task.value.id.value));

		const now = this.clock.now();
		let stopped: TimeEntry | null = null;
		if (running.value !== null) {
			const stop = running.value.stop(now);
			if (stop.isErr()) return err(stop.error);
			const saved = await this.timeEntries.update(stop.value);
			if (saved.isErr()) return err(saved.error);
			stopped = stop.value.clearEvents();
		}

		const id = TimeEntryId.of(this.ids.next());
		if (id.isErr()) return err(id.error);
		const started = TimeEntry.start({ id: id.value, taskId: task.value.id, at: now, note: input.note });
		const saved = await this.timeEntries.create(started);
		if (saved.isErr()) return err(saved.error);

		// Project workflow: starting work moves it to «in progress».
		const moved = await moveByWorkflow(task.value, 'start', this.configs, now);
		if (moved.isErr()) return err(moved.error);
		if (moved.value !== task.value) {
			const savedTask = await this.tasks.update(moved.value);
			if (savedTask.isErr()) return err(savedTask.error);
		}
		return ok({ started: started.clearEvents(), stopped });
	}
}
