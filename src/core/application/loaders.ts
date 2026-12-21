import { err, ok, type AsyncResult, type Result } from '../shared/result';
import { NotFoundError, type StorageError, type ValidationError } from '../shared/errors';
import type { ClockPort } from '../shared/clock';
import { LocalDate } from '../shared/time';
import type { Task } from '../domain/task/task';
import { TaskId } from '../domain/task/task-id';
import type { TaskRepository } from '../domain/task/task-repository';
import { DailyPlan } from '../domain/planning/daily-plan';
import type { DailyPlanRepository } from '../domain/planning/daily-plan-repository';
import type { PlanningSettingsPort } from './ports/planning-settings';

export async function loadTask(
	tasks: TaskRepository,
	rawId: string
): AsyncResult<Task, ValidationError | StorageError | NotFoundError> {
	const id = TaskId.of(rawId);
	if (id.isErr()) return err(id.error);
	const found = await tasks.findById(id.value);
	if (found.isErr()) return err(found.error);
	return found.value === null ? err(new NotFoundError('Task', rawId)) : ok(found.value);
}

/** `null` means today in the user's time zone. */
export function resolveDate(raw: string | null, clock: ClockPort): Result<LocalDate, ValidationError> {
	return raw === null ? ok(clock.today()) : LocalDate.parse(raw);
}

/**
 * If the day has no plan yet, one is opened in memory with the default
 * capacity; `persisted` tells the caller whether saving it needs `create` or
 * `update`.
 */
export interface LoadedPlan {
	readonly plan: DailyPlan;
	readonly persisted: boolean;
}

export async function loadOrOpenPlan(
	plans: DailyPlanRepository,
	settings: PlanningSettingsPort,
	clock: ClockPort,
	date: LocalDate
): AsyncResult<LoadedPlan, StorageError> {
	const found = await plans.findByDate(date);
	if (found.isErr()) return err(found.error);
	if (found.value !== null) return ok({ plan: found.value, persisted: true });
	const capacity = await settings.defaultCapacity();
	if (capacity.isErr()) return err(capacity.error);
	return ok({ plan: DailyPlan.open({ date, capacity: capacity.value, at: clock.now() }), persisted: false });
}

export function savePlan(
	plans: DailyPlanRepository,
	loaded: LoadedPlan,
	plan: DailyPlan
): AsyncResult<void, StorageError | NotFoundError> {
	return loaded.persisted ? plans.update(plan) : plans.create(plan);
}
