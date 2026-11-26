import { err, ok, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { Instant, LocalDate } from '../../shared/time';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByTaskIdsSpec, OpenTaskSpec } from '../../domain/task/task-specifications';
import type { CapacityUsage, DailyPlan } from '../../domain/planning/daily-plan';
import type { DailyPlanRepository } from '../../domain/planning/daily-plan-repository';
import { DailyAutoSchedulePolicy, type AutoScheduleProposal } from '../../domain/planning/daily-auto-schedule-policy';
import type { TimeEntry } from '../../domain/timetracking/time-entry';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import type { PlanningSettingsPort } from '../ports/planning-settings';
import { loadOrOpenPlan, resolveDate } from '../loaders';

/** Lo que pinta la vista "Hoy". */
export interface DayView {
	readonly date: LocalDate;
	/** `false` si el día aún no tiene plan guardado (se muestra con la capacidad por defecto). */
	readonly persisted: boolean;
	readonly plan: DailyPlan;
	/** Tareas del plan en su orden. */
	readonly tasks: readonly Task[];
	readonly usage: CapacityUsage;
	/** Cronómetro en marcha, sea o no de una tarea del plan. */
	readonly runningEntry: TimeEntry | null;
	/** Minutos imputados a cada tarea del plan: ese día y en total (incluye el cronómetro en marcha). */
	readonly tracked: ReadonlyMap<string, { readonly day: number; readonly total: number }>;
	/** Minutos imputados ese día a cualquier tarea del plan. */
	readonly trackedOnDay: number;
}

export class GetDayView {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly plans: DailyPlanRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly settings: PlanningSettingsPort,
		private readonly clock: ClockPort
	) {}

	async execute(date: string | null): AsyncResult<DayView, ValidationError | StorageError> {
		const day = resolveDate(date, this.clock);
		if (day.isErr()) return err(day.error);
		const loaded = await loadOrOpenPlan(this.plans, this.settings, this.clock, day.value);
		if (loaded.isErr()) return err(loaded.error);
		const { plan, persisted } = loaded.value;

		const found = await this.tasks.findMatching(new ByTaskIdsSpec(plan.taskIds));
		if (found.isErr()) return err(found.error);
		const byId = new Map(found.value.map((t) => [t.id.value, t]));
		const tasks = plan.taskIds.flatMap((id) => byId.get(id.value) ?? []);

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);

		const now = this.clock.now();
		const bounds = this.clock.dayBounds(day.value);
		const tracked = new Map<string, { day: number; total: number }>();
		for (const task of tasks) {
			const entries = await this.timeEntries.findByTask(task.id);
			if (entries.isErr()) return err(entries.error);
			const totalMs = entries.value.reduce((acc, e) => acc + e.elapsedMs(now), 0);
			const dayMs = entries.value.reduce((acc, e) => acc + overlapMs(e, bounds, now), 0);
			tracked.set(task.id.value, { day: Math.round(dayMs / 60_000), total: Math.round(totalMs / 60_000) });
		}
		const trackedOnDay = [...tracked.values()].reduce((acc, t) => acc + t.day, 0);

		return ok({ date: day.value, persisted, plan, tasks, usage: plan.usage(tasks), runningEntry: running.value, tracked, trackedOnDay });
	}
}

/** Milisegundos de la entrada que caen dentro de `bounds` (un cronómetro en marcha cuenta hasta `now`). */
function overlapMs(entry: TimeEntry, bounds: { start: Instant; end: Instant }, now: Instant): number {
	const start = Math.max(entry.startedAt.epochMs, bounds.start.epochMs);
	const end = Math.min((entry.endedAt ?? now).epochMs, bounds.end.epochMs);
	return Math.max(0, end - start);
}

/**
 * Propone qué tareas abiertas encajan en el día. No toca el plan: el usuario
 * acepta la propuesta con `ScheduleTasks`.
 */
export class ProposeAutoSchedule {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly plans: DailyPlanRepository,
		private readonly settings: PlanningSettingsPort,
		private readonly clock: ClockPort
	) {}

	async execute(date: string | null): AsyncResult<AutoScheduleProposal, ValidationError | StorageError> {
		const day = resolveDate(date, this.clock);
		if (day.isErr()) return err(day.error);
		const config = await this.settings.autoScheduleConfig();
		if (config.isErr()) return err(config.error);
		const policy = DailyAutoSchedulePolicy.create(config.value);
		if (policy.isErr()) return err(policy.error);

		const loaded = await loadOrOpenPlan(this.plans, this.settings, this.clock, day.value);
		if (loaded.isErr()) return err(loaded.error);
		const plan = loaded.value.plan;

		// Abiertas (candidatas) + las del plan (cuentan para la capacidad aunque ya estén hechas).
		const candidates = await this.tasks.findMatching(new OpenTaskSpec().or(new ByTaskIdsSpec(plan.taskIds)));
		if (candidates.isErr()) return err(candidates.error);

		const previous = await this.plans.findLatestBefore(day.value);
		if (previous.isErr()) return err(previous.error);
		let carriedOverIds: ReadonlySet<string> = new Set();
		if (previous.value !== null) {
			const previousTasks = await this.tasks.findMatching(new ByTaskIdsSpec(previous.value.taskIds));
			if (previousTasks.isErr()) return err(previousTasks.error);
			carriedOverIds = new Set(previous.value.unfinishedTaskIds(previousTasks.value).map((id) => id.value));
		}

		return ok(policy.value.propose({ plan, today: day.value, tasks: candidates.value, carriedOverIds }));
	}
}
