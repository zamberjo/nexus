import { combine, err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { Instant } from '../../shared/time';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { EmptyTimeEntryError } from '../../domain/timetracking/errors';
import { TimeEntry } from '../../domain/timetracking/time-entry';
import { TimeEntryId } from '../../domain/timetracking/time-entry-id';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { TimeRange } from '../../domain/timetracking/time-range';
import { loadTask } from '../loaders';

export interface LogManualTimeInput {
	readonly taskId: string;
	readonly startedAtEpochMs: number;
	readonly endedAtEpochMs: number;
	readonly note: string | null;
}

/** Logs a block already worked, by hand ("2 h on #123 yesterday"). */
export class LogManualTime {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly ids: IdGeneratorPort,
		private readonly clock: ClockPort
	) {}

	async execute(
		input: LogManualTimeInput
	): AsyncResult<TimeEntry, ValidationError | StorageError | NotFoundError | EmptyTimeEntryError> {
		const parsed = combine([
			TimeEntryId.of(this.ids.next()),
			Instant.fromEpochMs(input.startedAtEpochMs),
			Instant.fromEpochMs(input.endedAtEpochMs)
		]).andThen(([id, start, end]) => TimeRange.between(start, end).map((range) => ({ id, range })));
		if (parsed.isErr()) return err(parsed.error);

		const task = await loadTask(this.tasks, input.taskId);
		if (task.isErr()) return err(task.error);

		const entry = TimeEntry.logManual({
			id: parsed.value.id,
			taskId: task.value.id,
			range: parsed.value.range,
			note: input.note,
			at: this.clock.now()
		});
		if (entry.isErr()) return err(entry.error);
		const saved = await this.timeEntries.create(entry.value);
		return saved.isErr() ? err(saved.error) : ok(entry.value.clearEvents());
	}
}
