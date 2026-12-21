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

/** Everything the task inbox views (List, Table and Roadmap) need to filter and group. */
export interface Inbox {
	/** All non-deleted tasks, open and completed, in creation order. */
	readonly tasks: readonly Task[];
	/** Ids of the tasks in today's plan. */
	readonly plannedToday: ReadonlySet<string>;
	/** Tracked minutes per task (only tasks with time). */
	readonly trackedMinutes: ReadonlyMap<string, number>;
	/** Followed projects, for names and column order. */
	readonly projects: readonly GitHubProjectConfig[];
}

/**
 * The task inbox: every task plus the context its filters need. Filtering,
 * grouping and sorting belong to the view, which does them in memory.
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
