import { Specification } from '../../shared/specification';
import type { LocalDate } from '../../shared/time';
import type { Task } from '../task/task';
import type { DurationMinutes } from '../timetracking/duration-minutes';
import type { DailyPlan } from './daily-plan';

/** Tareas que aún no están en el plan del día dado. */
export class UnscheduledTasksSpec extends Specification<Task> {
	constructor(readonly plan: DailyPlan) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return !this.plan.includes(task.id);
	}
}

/**
 * Tareas cuya estimación cabe en el tiempo restante. Una tarea sin estimar
 * solo cabe si se proporciona una estimación por defecto (`fallback`).
 */
export class FitsInRemainingTimeSpec extends Specification<Task> {
	constructor(
		readonly remaining: DurationMinutes,
		readonly fallback: DurationMinutes | null
	) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		const estimate = task.estimate ?? this.fallback;
		return estimate !== null && estimate.isAtMost(this.remaining);
	}
}

/**
 * Tareas vencidas (fecha límite anterior a `today`) o arrastradas desde un
 * plan anterior sin completarse (`carriedOverIds`).
 */
export class OverdueOrCarriedOverSpec extends Specification<Task> {
	constructor(
		readonly today: LocalDate,
		readonly carriedOverIds: ReadonlySet<string>
	) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		if (this.carriedOverIds.has(task.id.value)) return true;
		return task.dueDate !== null && task.dueDate.isBefore(this.today);
	}
}
