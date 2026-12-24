import { Entity } from '../../shared/entity';
import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant, LocalDate } from '../../shared/time';
import type { Task } from '../task/task';
import type { TaskId } from '../task/task-id';
import { DurationMinutes } from '../timetracking/duration-minutes';
import type { DailyCapacity } from './daily-capacity';
import { TaskAlreadyPlannedError, TaskNotPlannedError } from './errors';
import { DAILY_PLAN_AGGREGATE, type DailyPlanEvent } from './events';

export interface DailyPlanProps {
	/** Plan identity: at most one plan per calendar day. */
	readonly date: LocalDate;
	readonly capacity: DailyCapacity;
	/** The day's tasks, in the order the user wants to tackle them. */
	readonly taskIds: readonly TaskId[];
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

/** Summary for the capacity bar on "Today". */
export interface CapacityUsage {
	/** What is left of the plan's capacity for tasks, without the fixed blocks. */
	readonly capacity: DurationMinutes;
	/** Time taken by fixed blocks. */
	readonly reserved: DurationMinutes;
	/** Sum of the estimates of planned tasks (open or completed today). */
	readonly planned: DurationMinutes;
	readonly remaining: DurationMinutes;
	/** Minutes over capacity; 0 if not overloaded. */
	readonly overload: DurationMinutes;
	/** Planned tasks without an estimate: the bar can't count them. */
	readonly unestimatedCount: number;
	readonly isOverloaded: boolean;
}

type EventOf<T extends DailyPlanEvent['type']> = Extract<DailyPlanEvent, { type: T }>;

/**
 * A day's plan: which tasks get done, in what order and with what time
 * budget. References tasks by id (they are separate aggregates).
 */
export class DailyPlan extends Entity<LocalDate> {
	private constructor(
		private readonly props: DailyPlanProps,
		readonly domainEvents: readonly DailyPlanEvent[]
	) {
		super();
	}

	static open(input: { date: LocalDate; capacity: DailyCapacity; at: Instant }): DailyPlan {
		return new DailyPlan({ date: input.date, capacity: input.capacity, taskIds: [], createdAt: input.at, updatedAt: input.at }, [
			{
				type: 'DailyPlanOpened',
				aggregateType: DAILY_PLAN_AGGREGATE,
				aggregateId: input.date.iso,
				occurredAt: input.at,
				payload: { date: input.date.iso, capacityMinutes: input.capacity.available.minutes }
			}
		]);
	}

	static reconstitute(props: DailyPlanProps): Result<DailyPlan, ValidationError> {
		const ids = props.taskIds.map((id) => id.value);
		if (new Set(ids).size !== ids.length) {
			return err(new ValidationError('dailyPlan.taskIds', 'contains duplicates'));
		}
		return ok(new DailyPlan(props, []));
	}

	get id(): LocalDate {
		return this.props.date;
	}
	get date(): LocalDate {
		return this.props.date;
	}
	get capacity(): DailyCapacity {
		return this.props.capacity;
	}
	get taskIds(): readonly TaskId[] {
		return this.props.taskIds;
	}
	get createdAt(): Instant {
		return this.props.createdAt;
	}
	get updatedAt(): Instant {
		return this.props.updatedAt;
	}

	includes(taskId: TaskId): boolean {
		return this.props.taskIds.some((id) => id.equals(taskId));
	}

	/** Appends the task to the end of the plan. */
	schedule(taskId: TaskId, at: Instant): Result<DailyPlan, TaskAlreadyPlannedError> {
		if (this.includes(taskId)) return err(new TaskAlreadyPlannedError(taskId.value, this.date.iso));
		const taskIds = [...this.taskIds, taskId];
		return ok(
			this.next({ taskIds }, at, 'TaskScheduledForDay', {
				date: this.date.iso,
				taskId: taskId.value,
				position: taskIds.length - 1
			})
		);
	}

	/** Adds several tasks in order; fails as a whole if any was already planned. */
	scheduleAll(taskIds: readonly TaskId[], at: Instant): Result<DailyPlan, TaskAlreadyPlannedError> {
		return taskIds.reduce<Result<DailyPlan, TaskAlreadyPlannedError>>(
			(acc, id) => acc.andThen((plan) => plan.schedule(id, at)),
			ok(this)
		);
	}

	unschedule(taskId: TaskId, at: Instant): Result<DailyPlan, TaskNotPlannedError> {
		if (!this.includes(taskId)) return err(new TaskNotPlannedError(taskId.value, this.date.iso));
		return ok(
			this.next({ taskIds: this.taskIds.filter((id) => !id.equals(taskId)) }, at, 'TaskUnscheduledFromDay', {
				date: this.date.iso,
				taskId: taskId.value
			})
		);
	}

	/** Moves a task to `toIndex` (clamped to the valid range). Meant for `J/K` with a modifier. */
	reorder(taskId: TaskId, toIndex: number, at: Instant): Result<DailyPlan, TaskNotPlannedError> {
		if (!this.includes(taskId)) return err(new TaskNotPlannedError(taskId.value, this.date.iso));
		const rest = this.taskIds.filter((id) => !id.equals(taskId));
		const index = Math.max(0, Math.min(rest.length, Math.trunc(toIndex)));
		const taskIds = [...rest.slice(0, index), taskId, ...rest.slice(index)];
		if (taskIds.every((id, i) => id.equals(this.taskIds[i]!))) return ok(this);
		return ok(
			this.next({ taskIds }, at, 'DailyPlanReordered', {
				date: this.date.iso,
				taskIds: taskIds.map((id) => id.value)
			})
		);
	}

	changeCapacity(capacity: DailyCapacity, at: Instant): DailyPlan {
		if (capacity.equals(this.capacity)) return this;
		return this.next({ capacity }, at, 'DailyCapacityChanged', {
			date: this.date.iso,
			capacityMinutes: capacity.available.minutes
		});
	}

	/**
	 * Computes the capacity bar. `tasks` may include tasks outside the plan
	 * (ignored); plan tasks missing from it don't count.
	 */
	usage(tasks: readonly Task[], reserved: DurationMinutes = DurationMinutes.ZERO): CapacityUsage {
		const planned = tasks.filter((t) => this.includes(t.id));
		const plannedMinutes = planned.reduce((acc, t) => acc + (t.estimate?.minutes ?? 0), 0);
		const capacity = this.capacity.available.minusOrZero(reserved);
		const capacityMinutes = capacity.minutes;
		const toDuration = (m: number) => DurationMinutes.of(m).unwrapOr(DurationMinutes.ZERO);
		return {
			capacity,
			reserved,
			planned: toDuration(plannedMinutes),
			remaining: toDuration(Math.max(0, capacityMinutes - plannedMinutes)),
			overload: toDuration(Math.max(0, plannedMinutes - capacityMinutes)),
			unestimatedCount: planned.filter((t) => t.estimate === null).length,
			isOverloaded: plannedMinutes > capacityMinutes
		};
	}

	/** Plan tasks left unfinished: candidates to carry over to the next day. */
	unfinishedTaskIds(tasks: readonly Task[]): readonly TaskId[] {
		const completed = new Set(tasks.filter((t) => t.isCompleted).map((t) => t.id.value));
		return this.taskIds.filter((id) => !completed.has(id.value));
	}

	clearEvents(): DailyPlan {
		return this.domainEvents.length === 0 ? this : new DailyPlan(this.props, []);
	}

	private next<T extends DailyPlanEvent['type']>(
		changes: Partial<DailyPlanProps>,
		at: Instant,
		type: T,
		payload: EventOf<T>['payload']
	): DailyPlan {
		const event = {
			type,
			aggregateType: DAILY_PLAN_AGGREGATE,
			aggregateId: this.date.iso,
			occurredAt: at,
			payload
		} as EventOf<T>;
		const updatedAt = at.isAfter(this.updatedAt) ? at : this.updatedAt;
		return new DailyPlan({ ...this.props, ...changes, updatedAt }, [...this.domainEvents, event]);
	}
}
