import { combine, err, ok, type AsyncResult } from '../../shared/result';
import { ValidationError, type NotFoundError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { LocalDate } from '../../shared/time';
import type { Task } from '../../domain/task/task';
import { TaskId } from '../../domain/task/task-id';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByTaskIdsSpec, OpenTaskSpec } from '../../domain/task/task-specifications';
import { DailyPlan, type CapacityUsage } from '../../domain/planning/daily-plan';
import { reservedTime } from '../../domain/planning/fixed-block';
import type { FixedBlockRepository } from '../../domain/planning/fixed-block-repository';
import type { DailyPlanRepository } from '../../domain/planning/daily-plan-repository';
import type { TaskAlreadyPlannedError, TaskNotPlannedError } from '../../domain/planning/errors';
import type { PlanningSettingsPort } from '../ports/planning-settings';
import type { ScheduleTasks, UnscheduleTask } from './plan-day';

/** Eight weeks: longer than any sprint, short enough to draw. */
const MAX_DAYS = 56;

export interface PlannedDay {
	readonly date: LocalDate;
	readonly tasks: readonly Task[];
	readonly usage: CapacityUsage;
}

export interface PlanRange {
	readonly days: readonly PlannedDay[];
	readonly unplanned: readonly Task[];
}

export class GetPlanRange {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly plans: DailyPlanRepository,
		private readonly settings: PlanningSettingsPort,
		private readonly blocks: FixedBlockRepository,
		private readonly clock: ClockPort
	) {}

	async execute(from: string, to: string): AsyncResult<PlanRange, ValidationError | StorageError> {
		const range = combine([LocalDate.parse(from), LocalDate.parse(to)]);
		if (range.isErr()) return err(range.error);
		const [first, last] = range.value;
		const length = first.daysUntil(last) + 1;
		if (length < 1 || length > MAX_DAYS) return err(new ValidationError('range', `must be between 1 and ${MAX_DAYS} days`));

		const [found, capacity, blocks] = await Promise.all([this.plans.findBetween(first, last), this.settings.defaultCapacity(), this.blocks.all()]);
		if (found.isErr()) return err(found.error);
		if (capacity.isErr()) return err(capacity.error);
		if (blocks.isErr()) return err(blocks.error);
		const planned = found.value.flatMap((p) => p.taskIds);
		const tasks = await this.tasks.findMatching(new OpenTaskSpec().or(new ByTaskIdsSpec(planned)));
		if (tasks.isErr()) return err(tasks.error);

		const byId = new Map(tasks.value.map((t) => [t.id.value, t]));
		const byDate = new Map(found.value.map((p) => [p.date.iso, p]));
		const now = this.clock.now();
		const days = Array.from({ length }, (_, i): PlannedDay => {
			const date = first.plusDays(i);
			const plan = byDate.get(date.iso) ?? DailyPlan.open({ date, capacity: capacity.value, at: now });
			const ofDay = plan.taskIds.flatMap((id) => byId.get(id.value) ?? []);
			return { date, tasks: ofDay, usage: plan.usage(ofDay, reservedTime(blocks.value, date)) };
		});
		const plannedIds = new Set(planned.map((id) => id.value));
		return ok({ days, unplanned: tasks.value.filter((t) => !t.isCompleted && !plannedIds.has(t.id.value)) });
	}
}

/**
 * The task is added to the new day before leaving the old one: if the second
 * step fails, it is in both days instead of in none.
 */
export class MovePlannedTask {
	constructor(
		private readonly plans: DailyPlanRepository,
		private readonly schedule: ScheduleTasks,
		private readonly unschedule: UnscheduleTask
	) {}

	async execute(input: { taskId: string; from: string; to: string }): AsyncResult<void, ValidationError | StorageError | NotFoundError | TaskNotPlannedError | TaskAlreadyPlannedError> {
		if (input.from === input.to) return ok(undefined);
		const parsed = combine([TaskId.of(input.taskId), LocalDate.parse(input.to)]);
		if (parsed.isErr()) return err(parsed.error);
		const [taskId, to] = parsed.value;
		const target = await this.plans.findByDate(to);
		if (target.isErr()) return err(target.error);
		// Already planned there too: moving it only takes it out of the first day.
		if (target.value?.includes(taskId) !== true) {
			const added = await this.schedule.execute({ date: input.to, taskIds: [input.taskId] });
			if (added.isErr()) return err(added.error);
		}
		const removed = await this.unschedule.execute({ date: input.from, taskId: input.taskId });
		return removed.isErr() ? err(removed.error) : ok(undefined);
	}
}
