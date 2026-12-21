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
	/** `null` while the timer is still running. */
	readonly endedAt: Instant | null;
	readonly source: TimeEntrySource;
	readonly note: string | null;
	readonly updatedAt: Instant;
}

const MS_PER_MINUTE = 60_000;

/**
 * A work session logged against a task. It is auditable: pausing a timer
 * closes the running entry and resuming opens a new one, so the history
 * shows exactly when the work happened.
 *
 * A task's total time is the sum of its entries (see `TimeSyncPolicy`),
 * not a denormalized counter on `Task`.
 */
export class TimeEntry extends Entity<TimeEntryId> {
	private constructor(
		private readonly props: TimeEntryProps,
		readonly domainEvents: readonly TimeEntryEvent[]
	) {
		super();
	}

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

	/** Manual entry for a block already worked ("2h yesterday on #123"). */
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

	/** Closed range of the entry; `null` while it is running. */
	get range(): TimeRange | null {
		if (this.props.endedAt === null) return null;
		// The endedAt >= startedAt invariant is checked on every construction path.
		return TimeRange.between(this.props.startedAt, this.props.endedAt).unwrapOr(null);
	}

	/** Milliseconds worked; for a running entry, up to `now`. */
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

	/** Manual edit of the block (e.g. fixing a timer that was left running). */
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
	 * Deletes the block (logged by mistake). Persistence stores it as a
	 * tombstone and it stops counting toward the task's time. A running timer
	 * can't be deleted: stop it first.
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
