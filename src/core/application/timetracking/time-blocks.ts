import { combine, err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, type StorageError, type ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { Instant } from '../../shared/time';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { EmptyTimeEntryError, TimeEntryStillRunningError } from '../../domain/timetracking/errors';
import type { TimeEntry } from '../../domain/timetracking/time-entry';
import { TimeEntryId } from '../../domain/timetracking/time-entry-id';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { TimeRange } from '../../domain/timetracking/time-range';
import { loadTask } from '../loaders';

/** Bloques de tiempo de una tarea, del más reciente al más antiguo, y su total. */
export interface TaskTime {
	readonly entries: readonly TimeEntry[];
	/** Minutos imputados, contando lo que lleva el cronómetro si está en marcha. */
	readonly trackedMinutes: number;
}

export class ListTimeEntries {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly clock: ClockPort
	) {}

	async execute(taskId: string): AsyncResult<TaskTime, ValidationError | StorageError | NotFoundError> {
		const task = await loadTask(this.tasks, taskId);
		if (task.isErr()) return err(task.error);
		const entries = await this.timeEntries.findByTask(task.value.id);
		if (entries.isErr()) return err(entries.error);
		const now = this.clock.now();
		const totalMs = entries.value.reduce((acc, e) => acc + e.elapsedMs(now), 0);
		return ok({ entries: [...entries.value].reverse(), trackedMinutes: Math.round(totalMs / 60_000) });
	}
}

export interface AdjustTimeEntryInput {
	readonly entryId: string;
	readonly startedAtEpochMs: number;
	readonly endedAtEpochMs: number;
	readonly note: string | null;
}

/** Corrige un bloque ya terminado: inicio, fin y nota. */
export class AdjustTimeEntry {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly clock: ClockPort
	) {}

	async execute(
		input: AdjustTimeEntryInput
	): AsyncResult<TimeEntry, ValidationError | StorageError | NotFoundError | TimeEntryStillRunningError | EmptyTimeEntryError> {
		const entry = await loadEntry(this.timeEntries, input.entryId);
		if (entry.isErr()) return err(entry.error);
		const range = combine([Instant.fromEpochMs(input.startedAtEpochMs), Instant.fromEpochMs(input.endedAtEpochMs)]).andThen(
			([start, end]) => TimeRange.between(start, end)
		);
		if (range.isErr()) return err(range.error);
		const now = this.clock.now();
		const adjusted = entry.value.adjust(range.value, now);
		if (adjusted.isErr()) return err(adjusted.error);
		const withNote = adjusted.value.withNote(input.note, now);
		const saved = await this.timeEntries.update(withNote);
		return saved.isErr() ? err(saved.error) : ok(withNote.clearEvents());
	}
}

/** Borra un bloque imputado por error. El tiempo de la tarea baja y la siguiente sincronización lo corrige en GitHub. */
export class DeleteTimeEntry {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly clock: ClockPort
	) {}

	async execute(entryId: string): AsyncResult<void, ValidationError | StorageError | NotFoundError | TimeEntryStillRunningError> {
		const entry = await loadEntry(this.timeEntries, entryId);
		if (entry.isErr()) return err(entry.error);
		const removed = entry.value.remove(this.clock.now());
		if (removed.isErr()) return err(removed.error);
		return this.timeEntries.remove(removed.value);
	}
}

async function loadEntry(
	timeEntries: TimeEntryRepository,
	rawId: string
): AsyncResult<TimeEntry, ValidationError | StorageError | NotFoundError> {
	const id = TimeEntryId.of(rawId);
	if (id.isErr()) return err(id.error);
	const found = await timeEntries.findById(id.value);
	if (found.isErr()) return err(found.error);
	return found.value === null ? err(new NotFoundError('TimeEntry', rawId)) : ok(found.value);
}
