import { err, type AsyncResult } from '../../shared/result';
import { NotFoundError } from '../../shared/errors';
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
