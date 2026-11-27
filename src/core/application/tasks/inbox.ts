import { err, ok, type AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { AnySpecification } from '../../shared/specification';
import type { GitHubProjectConfig } from '../../domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { DailyPlanRepository } from '../../domain/planning/daily-plan-repository';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';

/** Todo lo que necesitan las vistas de la Bandeja (Lista, Tabla y Roadmap) para filtrar y agrupar. */
export interface Inbox {
	/** Todas las tareas vivas, abiertas y completadas, por orden de alta. */
	readonly tasks: readonly Task[];
	/** Ids de las tareas del plan de hoy. */
	readonly plannedToday: ReadonlySet<string>;
	/** Minutos imputados a cada tarea (solo las que tienen tiempo). */
	readonly trackedMinutes: ReadonlyMap<string, number>;
	/** Projects seguidos, para nombres y orden de columnas. */
	readonly projects: readonly GitHubProjectConfig[];
}

/**
 * Bandeja: todas las tareas con el contexto que piden los filtros. Filtrar,
 * agrupar y ordenar es cosa de la vista, que lo hace en memoria sobre esto.
 */
export class GetInbox {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly plans: DailyPlanRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort
	) {}

	async execute(): AsyncResult<Inbox, StorageError> {
		const tasks = await this.tasks.findMatching(new AnySpecification<Task>());
		if (tasks.isErr()) return err(tasks.error);
		const plan = await this.plans.findByDate(this.clock.today());
		if (plan.isErr()) return err(plan.error);
		const totals = await this.timeEntries.sumByTask(this.clock.now());
		if (totals.isErr()) return err(totals.error);
		const projects = await this.configs.findAll();
		if (projects.isErr()) return err(projects.error);
		return ok({
			tasks: tasks.value,
			plannedToday: new Set(plan.value?.taskIds.map((id) => id.value) ?? []),
			trackedMinutes: new Map([...totals.value].map(([id, ms]) => [id, Math.round(ms / 60_000)])),
			projects: projects.value
		});
	}
}
