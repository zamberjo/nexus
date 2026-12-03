import { err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, type StorageError } from '../../shared/errors';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import type { StartTimer, StartTimerError, StartTimerOutput } from './start-timer';

/**
 * Reanuda tras una pausa: arranca el cronómetro de la tarea del último bloque
 * terminado. Pausar es parar (`StopTimer`); reanudar abre un bloque nuevo.
 */
export class ResumeTimer {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly start: StartTimer
	) {}

	async execute(): AsyncResult<StartTimerOutput, StartTimerError> {
		const latest = await this.timeEntries.findLatestStopped();
		if (latest.isErr()) return err(latest.error);
		if (latest.value === null) return err(new NotFoundError('TimeEntry', 'latest stopped'));
		return this.start.execute({ taskId: latest.value.taskId.value, note: null });
	}
}

/** Tarea del último bloque cronometrado (la que reanudaría `ResumeTimer`), o `null`. */
export class GetLastTimedTask {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly tasks: TaskRepository
	) {}

	async execute(): AsyncResult<Task | null, StorageError> {
		const latest = await this.timeEntries.findLatestStopped();
		if (latest.isErr()) return err(latest.error);
		if (latest.value === null) return ok(null);
		const task = await this.tasks.findById(latest.value.taskId);
		return task.map((t) => (t !== null && !t.isCompleted ? t : null));
	}
}
