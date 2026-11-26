import { Entity } from '../../shared/entity';
import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../task/task-id';
import { EmptyTimeEntryError, TimeEntryAlreadyStoppedError, TimeEntryStillRunningError } from './errors';
import { TIME_ENTRY_AGGREGATE, type TimeEntryEvent } from './events';
import { TimeRange } from './time-range';
import type { TimeEntryId } from './time-entry-id';

export const TIME_ENTRY_SOURCES = ['timer', 'manual'] as const;
export type TimeEntrySource = (typeof TIME_ENTRY_SOURCES)[number];

export interface TimeEntryProps {
	readonly id: TimeEntryId;
	readonly taskId: TaskId;
	readonly startedAt: Instant;
	/** `null` mientras el cronómetro sigue corriendo. */
	readonly endedAt: Instant | null;
	readonly source: TimeEntrySource;
	readonly note: string | null;
	readonly updatedAt: Instant;
}

const MS_PER_MINUTE = 60_000;

/**
 * Sesión de trabajo imputada a una tarea. Es auditable: pausar un cronómetro
 * cierra la entrada en curso y reanudar abre una nueva, de modo que el
 * historial refleja exactamente cuándo se trabajó.
 *
 * El tiempo total de una tarea es la suma de sus entradas (ver
 * `TimeSyncPolicy`), no un contador denormalizado en `Task`.
 */
export class TimeEntry extends Entity<TimeEntryId> {
	private constructor(
		private readonly props: TimeEntryProps,
		readonly domainEvents: readonly TimeEntryEvent[]
	) {
		super();
	}

	/** Arranca el cronómetro sobre una tarea. */
	static start(input: { id: TimeEntryId; taskId: TaskId; at: Instant; note: string | null }): TimeEntry {
		const props: TimeEntryProps = {
			id: input.id,
			taskId: input.taskId,
			startedAt: input.at,
			endedAt: null,
			source: 'timer',
			note: normalizeNote(input.note),
			updatedAt: input.at
		};
		return new TimeEntry(props, [
			{
				type: 'TimeEntryStarted',
				aggregateType: TIME_ENTRY_AGGREGATE,
				aggregateId: input.id.value,
				occurredAt: input.at,
				payload: { taskId: input.taskId.value, startedAt: input.at.epochMs }
			}
		]);
	}

	/** Imputación manual de un bloque ya trabajado ("ayer 2h en #123"). */
	static logManual(input: {
		id: TimeEntryId;
		taskId: TaskId;
		range: TimeRange;
		note: string | null;
		at: Instant;
	}): Result<TimeEntry, EmptyTimeEntryError> {
		if (input.range.durationMs < MS_PER_MINUTE) return err(new EmptyTimeEntryError());
		const props: TimeEntryProps = {
			id: input.id,
			taskId: input.taskId,
			startedAt: input.range.start,
			endedAt: input.range.end,
			source: 'manual',
			note: normalizeNote(input.note),
			updatedAt: input.at
		};
		return ok(
			new TimeEntry(props, [
				{
					type: 'TimeEntryLogged',
					aggregateType: TIME_ENTRY_AGGREGATE,
					aggregateId: input.id.value,
					occurredAt: input.at,
					payload: {
						taskId: input.taskId.value,
						startedAt: input.range.start.epochMs,
						endedAt: input.range.end.epochMs
					}
				}
			])
		);
	}

	static reconstitute(props: TimeEntryProps): Result<TimeEntry, ValidationError> {
		if (props.endedAt !== null && props.endedAt.isBefore(props.startedAt)) {
			return err(new ValidationError('timeEntry.endedAt', 'cannot be before startedAt'));
		}
		return ok(new TimeEntry({ ...props, note: normalizeNote(props.note) }, []));
	}

	get id(): TimeEntryId {
		return this.props.id;
	}
	get taskId(): TaskId {
		return this.props.taskId;
	}
	get startedAt(): Instant {
		return this.props.startedAt;
	}
	get endedAt(): Instant | null {
		return this.props.endedAt;
	}
	get source(): TimeEntrySource {
		return this.props.source;
	}
	get note(): string | null {
		return this.props.note;
	}
	get updatedAt(): Instant {
		return this.props.updatedAt;
	}
	get isRunning(): boolean {
		return this.props.endedAt === null;
	}

	/** Rango cerrado de la entrada; `null` si sigue corriendo. */
	get range(): TimeRange | null {
		if (this.props.endedAt === null) return null;
		// La invariante endedAt >= startedAt se valida en todas las vías de construcción.
		return TimeRange.between(this.props.startedAt, this.props.endedAt).unwrapOr(null);
	}

	/** Milisegundos trabajados; para una entrada en curso, hasta `now`. */
	elapsedMs(now: Instant): number {
		const end = this.props.endedAt ?? now;
		return Math.max(0, end.msSince(this.props.startedAt));
	}

	stop(at: Instant): Result<TimeEntry, TimeEntryAlreadyStoppedError | ValidationError> {
		if (!this.isRunning) return err(new TimeEntryAlreadyStoppedError(this.id.value));
		return TimeRange.between(this.startedAt, at).map(
			(range) =>
				new TimeEntry({ ...this.props, endedAt: range.end, updatedAt: at }, [
					...this.domainEvents,
					{
						type: 'TimeEntryStopped',
						aggregateType: TIME_ENTRY_AGGREGATE,
						aggregateId: this.id.value,
						occurredAt: at,
						payload: { taskId: this.taskId.value, startedAt: range.start.epochMs, endedAt: range.end.epochMs }
					}
				])
		);
	}

	/** Edición manual del bloque (corregir un olvido de parar el cronómetro, p. ej.). */
	adjust(
		range: TimeRange,
		at: Instant
	): Result<TimeEntry, TimeEntryStillRunningError | EmptyTimeEntryError> {
		if (this.isRunning) return err(new TimeEntryStillRunningError(this.id.value));
		if (range.durationMs < MS_PER_MINUTE) return err(new EmptyTimeEntryError());
		return ok(
			new TimeEntry({ ...this.props, startedAt: range.start, endedAt: range.end, updatedAt: at }, [
				...this.domainEvents,
				{
					type: 'TimeEntryAdjusted',
					aggregateType: TIME_ENTRY_AGGREGATE,
					aggregateId: this.id.value,
					occurredAt: at,
					payload: { taskId: this.taskId.value, startedAt: range.start.epochMs, endedAt: range.end.epochMs }
				}
			])
		);
	}

	/**
	 * Borra el bloque (imputado por error). La persistencia lo guarda como
	 * tombstone y deja de contar en el tiempo de la tarea. Un cronómetro en
	 * marcha no se borra: primero hay que pararlo.
	 */
	remove(at: Instant): Result<TimeEntry, TimeEntryStillRunningError> {
		if (this.isRunning || this.endedAt === null) return err(new TimeEntryStillRunningError(this.id.value));
		return ok(
			new TimeEntry({ ...this.props, updatedAt: at }, [
				...this.domainEvents,
				{
					type: 'TimeEntryRemoved',
					aggregateType: TIME_ENTRY_AGGREGATE,
					aggregateId: this.id.value,
					occurredAt: at,
					payload: { taskId: this.taskId.value, startedAt: this.startedAt.epochMs, endedAt: this.endedAt.epochMs }
				}
			])
		);
	}

	withNote(note: string | null, at: Instant): TimeEntry {
		return new TimeEntry({ ...this.props, note: normalizeNote(note), updatedAt: at }, this.domainEvents);
	}

	clearEvents(): TimeEntry {
		return this.domainEvents.length === 0 ? this : new TimeEntry(this.props, []);
	}
}

function normalizeNote(note: string | null): string | null {
	if (note === null) return null;
	const trimmed = note.trim();
	return trimmed.length === 0 ? null : trimmed;
}
