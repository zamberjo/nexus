import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import type { TimeEntry } from '../../domain/timetracking/time-entry';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { NoRunningTimerError } from '../errors';

/** Para el cronómetro en marcha, sea de la tarea que sea (atajo global). */
export class StopTimer {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly clock: ClockPort
	) {}

	async execute(): AsyncResult<
		TimeEntry,
		StorageError | NotFoundError | ValidationError | NoRunningTimerError | TimeEntryAlreadyStoppedError
	> {
		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		if (running.value === null) return err(new NoRunningTimerError());

		const stopped = running.value.stop(this.clock.now());
		if (stopped.isErr()) return err(stopped.error);
		const saved = await this.timeEntries.update(stopped.value);
		return saved.isErr() ? err(saved.error) : ok(stopped.value.clearEvents());
	}
}
