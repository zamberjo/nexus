import { combineAll, err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, type StorageError, type ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { TaskId } from '../../domain/task/task-id';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByTaskIdsSpec } from '../../domain/task/task-specifications';
import { DailyCapacity } from '../../domain/planning/daily-capacity';
import type { DailyPlan } from '../../domain/planning/daily-plan';
import type { DailyPlanRepository } from '../../domain/planning/daily-plan-repository';
import type { TaskAlreadyPlannedError, TaskNotPlannedError } from '../../domain/planning/errors';
import type { PlanningSettingsPort } from '../ports/planning-settings';
import { loadOrOpenPlan, resolveDate, savePlan, type LoadedPlan } from '../loaders';

type PlanError = ValidationError | StorageError | NotFoundError;

/**
 * Commands on a day's plan (`date: null` is today). All of them open the plan
 * with the default capacity if it didn't exist yet, and write nothing if the
 * transition leaves the plan unchanged.
 */
abstract class PlanCommand {
	constructor(
		protected readonly plans: DailyPlanRepository,
		protected readonly settings: PlanningSettingsPort,
		protected readonly clock: ClockPort
	) {}

	protected async load(date: string | null): AsyncResult<LoadedPlan, PlanError> {
		const day = resolveDate(date, this.clock);
		if (day.isErr()) return err(day.error);
		return loadOrOpenPlan(this.plans, this.settings, this.clock, day.value);
	}

	protected async save(loaded: LoadedPlan, plan: DailyPlan): AsyncResult<DailyPlan, PlanError> {
		if (loaded.persisted && plan.domainEvents.length === 0) return ok(plan);
		const saved = await savePlan(this.plans, loaded, plan);
		return saved.isErr() ? err(saved.error) : ok(plan.clearEvents());
	}
}

/** Appends tasks to the end of the plan in the given order (also takes an auto-schedule proposal). */
export class ScheduleTasks extends PlanCommand {
	constructor(
		private readonly tasks: TaskRepository,
		plans: DailyPlanRepository,
		settings: PlanningSettingsPort,
		clock: ClockPort
	) {
		super(plans, settings, clock);
	}

	async execute(input: { date: string | null; taskIds: readonly string[] }): AsyncResult<DailyPlan, PlanError | TaskAlreadyPlannedError> {
		const ids = combineAll(input.taskIds.map(TaskId.of));
		if (ids.isErr()) return err(ids.error);
		const found = await this.tasks.findMatching(new ByTaskIdsSpec(ids.value));
		if (found.isErr()) return err(found.error);
		const missing = ids.value.find((id) => !found.value.some((t) => t.id.equals(id)));
		if (missing !== undefined) return err(new NotFoundError('Task', missing.value));

		const loaded = await this.load(input.date);
		if (loaded.isErr()) return err(loaded.error);
		const plan = loaded.value.plan.scheduleAll(ids.value, this.clock.now());
		return plan.isErr() ? err(plan.error) : this.save(loaded.value, plan.value);
	}
}

export class UnscheduleTask extends PlanCommand {
	async execute(input: { date: string | null; taskId: string }): AsyncResult<DailyPlan, PlanError | TaskNotPlannedError> {
		const id = TaskId.of(input.taskId);
		if (id.isErr()) return err(id.error);
		const loaded = await this.load(input.date);
		if (loaded.isErr()) return err(loaded.error);
		const plan = loaded.value.plan.unschedule(id.value, this.clock.now());
		return plan.isErr() ? err(plan.error) : this.save(loaded.value, plan.value);
	}
}

export class ReorderPlannedTask extends PlanCommand {
	async execute(input: {
		date: string | null;
		taskId: string;
		toIndex: number;
	}): AsyncResult<DailyPlan, PlanError | TaskNotPlannedError> {
		const id = TaskId.of(input.taskId);
		if (id.isErr()) return err(id.error);
		const loaded = await this.load(input.date);
		if (loaded.isErr()) return err(loaded.error);
		const plan = loaded.value.plan.reorder(id.value, input.toIndex, this.clock.now());
		return plan.isErr() ? err(plan.error) : this.save(loaded.value, plan.value);
	}
}

export class ChangeDailyCapacity extends PlanCommand {
	async execute(input: { date: string | null; minutes: number }): AsyncResult<DailyPlan, PlanError> {
		const capacity = DailyCapacity.of(input.minutes);
		if (capacity.isErr()) return err(capacity.error);
		const loaded = await this.load(input.date);
		if (loaded.isErr()) return err(loaded.error);
		return this.save(loaded.value, loaded.value.plan.changeCapacity(capacity.value, this.clock.now()));
	}
}
