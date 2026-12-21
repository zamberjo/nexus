import { Specification } from '../../shared/specification';
import type { LocalDate } from '../../shared/time';
import type { Task } from '../task/task';
import type { DurationMinutes } from '../timetracking/duration-minutes';
import type { DailyPlan } from './daily-plan';

/** Tasks not yet in the given day's plan. */
export class UnscheduledTasksSpec extends Specification<Task> {
	constructor(readonly plan: DailyPlan) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return !this.plan.includes(task.id);
	}
}

/**
 * Tasks whose estimate fits in the remaining time. An unestimated task
 * only fits if a default estimate (`fallback`) is given.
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
 * Overdue tasks (deadline before `today`) or tasks carried over unfinished
 * from an earlier plan (`carriedOverIds`).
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
