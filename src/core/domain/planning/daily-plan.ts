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
	/** Identidad del plan: hay como mucho un plan por día civil. */
	readonly date: LocalDate;
	readonly capacity: DailyCapacity;
	/** Tareas del día, en el orden en que el usuario quiere abordarlas. */
	readonly taskIds: readonly TaskId[];
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

/** Resumen de la barra de capacidad de "Hoy". */
export interface CapacityUsage {
	readonly capacity: DurationMinutes;
	/** Suma de estimaciones de las tareas planificadas (abiertas o ya completadas hoy). */
	readonly planned: DurationMinutes;
	readonly remaining: DurationMinutes;
	/** Minutos por encima de la capacidad; 0 si no hay sobrecarga. */
	readonly overload: DurationMinutes;
	/** Tareas planificadas sin estimar: la barra no puede contarlas. */
	readonly unestimatedCount: number;
	readonly isOverloaded: boolean;
}

type EventOf<T extends DailyPlanEvent['type']> = Extract<DailyPlanEvent, { type: T }>;

/**
 * Plan de un día: qué tareas se van a hacer, en qué orden y con qué
 * presupuesto de tiempo. Referencia tareas por id (agregados distintos).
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

	/** Añade la tarea al final del plan. */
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

	/** Añade varias tareas en orden; falla entera si alguna ya estaba planificada. */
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

	/** Mueve una tarea a `toIndex` (se acota al rango válido). Pensado para `J/K` con modificador. */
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
	 * Calcula la barra de capacidad. `tasks` puede contener tareas ajenas al
	 * plan (se ignoran); las tareas del plan que no aparezcan no suman.
	 */
	usage(tasks: readonly Task[]): CapacityUsage {
		const planned = tasks.filter((t) => this.includes(t.id));
		const plannedMinutes = planned.reduce((acc, t) => acc + (t.estimate?.minutes ?? 0), 0);
		const capacityMinutes = this.capacity.available.minutes;
		const toDuration = (m: number) => DurationMinutes.of(m).unwrapOr(DurationMinutes.ZERO);
		return {
			capacity: this.capacity.available,
			planned: toDuration(plannedMinutes),
			remaining: toDuration(Math.max(0, capacityMinutes - plannedMinutes)),
			overload: toDuration(Math.max(0, plannedMinutes - capacityMinutes)),
			unestimatedCount: planned.filter((t) => t.estimate === null).length,
			isOverloaded: plannedMinutes > capacityMinutes
		};
	}

	/** Tareas del plan que quedaron sin completar: candidatas a arrastrarse al día siguiente. */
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
