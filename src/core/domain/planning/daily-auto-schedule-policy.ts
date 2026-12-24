import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { LocalDate } from '../../shared/time';
import type { Task } from '../task/task';
import type { TaskId } from '../task/task-id';
import { OpenTaskSpec } from '../task/task-specifications';
import { DurationMinutes } from '../timetracking/duration-minutes';
import type { DailyPlan } from './daily-plan';
import { FitsInRemainingTimeSpec, OverdueOrCarriedOverSpec, UnscheduledTasksSpec } from './planning-specifications';

export interface AutoScheduleConfig {
	/**
	 * Kanban columns in order of preference (by name, case-insensitive), e.g.
	 * `['In Progress', 'Todo']`. Unlisted columns come after them; tasks with no
	 * column, last.
	 */
	readonly preferredColumns: readonly string[];
	/** Columns never proposed, e.g. `['Done', 'Blocked']`. */
	readonly excludedColumns: readonly string[];
	/** Estimate assumed for unestimated tasks; `null` = don't propose them. */
	readonly unestimatedFallback: DurationMinutes | null;
}

export interface AutoScheduleInput {
	readonly plan: DailyPlan;
	readonly today: LocalDate;
	/** Every known task (including those already planned, to compute the load). */
	readonly tasks: readonly Task[];
	/** Tasks left undone in earlier plans. */
	readonly carriedOverIds: ReadonlySet<string>;
	/** Time of the day taken by fixed blocks. */
	readonly reserved: DurationMinutes;
}

export type AutoScheduleSkipReason = 'no_estimate' | 'does_not_fit';

export interface AutoScheduleProposal {
	/** Tasks to add to the plan, in the order they should be tackled. */
	readonly toSchedule: readonly TaskId[];
	readonly skipped: readonly { readonly taskId: TaskId; readonly reason: AutoScheduleSkipReason }[];
	/** Time that would be left free after applying the proposal. */
	readonly remainingAfter: DurationMinutes;
}

/**
 * Proposes which tasks fit today given capacity, estimates, Kanban column and
 * priority. Pure and deterministic: it doesn't change the plan, it only
 * returns a proposal the user accepts (`DailyPlan.scheduleAll`).
 *
 * Order of preference:
 *  1. Overdue, or carried over from earlier days.
 *  2. Kanban column per `preferredColumns`.
 *  3. Priority (urgent → none).
 *  4. Nearest deadline (no deadline last).
 *  5. Shortest estimate (fills the gap better).
 *  6. Age, then id (stable tie-break).
 *
 * Greedy fill: a task that doesn't fit is skipped and the next ones, which
 * may be smaller, are still tried.
 */
export class DailyAutoSchedulePolicy {
	private constructor(readonly config: AutoScheduleConfig) {}

	static create(config: AutoScheduleConfig): Result<DailyAutoSchedulePolicy, ValidationError> {
		const preferred = new Set(config.preferredColumns.map(normalize));
		const clash = config.excludedColumns.find((c) => preferred.has(normalize(c)));
		if (clash !== undefined) {
			return err(new ValidationError('autoSchedule.excludedColumns', `"${clash}" is both preferred and excluded`));
		}
		return ok(new DailyAutoSchedulePolicy(config));
	}

	propose(input: AutoScheduleInput): AutoScheduleProposal {
		const urgentSpec = new OverdueOrCarriedOverSpec(input.today, input.carriedOverIds);
		const excluded = new Set(this.config.excludedColumns.map(normalize));
		const eligible = new OpenTaskSpec()
			.and(new UnscheduledTasksSpec(input.plan))
			.filter(input.tasks)
			.filter((t) => t.kanbanColumn === null || !excluded.has(normalize(t.kanbanColumn.name)));

		const ranked = [...eligible].sort((a, b) => this.compare(a, b, urgentSpec.isSatisfiedBy.bind(urgentSpec)));

		let remaining = input.plan.usage(input.tasks, input.reserved).remaining;
		const toSchedule: TaskId[] = [];
		const skipped: { taskId: TaskId; reason: AutoScheduleSkipReason }[] = [];

		for (const task of ranked) {
			const estimate = task.estimate ?? this.config.unestimatedFallback;
			if (estimate === null) {
				skipped.push({ taskId: task.id, reason: 'no_estimate' });
				continue;
			}
			if (!new FitsInRemainingTimeSpec(remaining, this.config.unestimatedFallback).isSatisfiedBy(task)) {
				skipped.push({ taskId: task.id, reason: 'does_not_fit' });
				continue;
			}
			toSchedule.push(task.id);
			remaining = remaining.minusOrZero(estimate);
		}

		return { toSchedule, skipped, remainingAfter: remaining };
	}

	private compare(a: Task, b: Task, isUrgent: (t: Task) => boolean): number {
		return (
			Number(isUrgent(b)) - Number(isUrgent(a)) ||
			this.columnRank(a) - this.columnRank(b) ||
			b.priority.rank - a.priority.rank ||
			compareDueDates(a, b) ||
			(a.estimate?.minutes ?? Number.MAX_SAFE_INTEGER) - (b.estimate?.minutes ?? Number.MAX_SAFE_INTEGER) ||
			a.createdAt.epochMs - b.createdAt.epochMs ||
			a.id.value.localeCompare(b.id.value)
		);
	}

	/** Preferred columns: their index. Other columns: after them. No column: last. */
	private columnRank(task: Task): number {
		const preferred = this.config.preferredColumns.length;
		if (task.kanbanColumn === null) return preferred + 1;
		const index = this.config.preferredColumns.findIndex((c) => normalize(c) === normalize(task.kanbanColumn!.name));
		return index === -1 ? preferred : index;
	}
}

function compareDueDates(a: Task, b: Task): number {
	if (a.dueDate === null && b.dueDate === null) return 0;
	if (a.dueDate === null) return 1;
	if (b.dueDate === null) return -1;
	return a.dueDate.iso.localeCompare(b.dueDate.iso);
}

function normalize(column: string): string {
	return column.trim().toLowerCase();
}
