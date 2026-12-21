import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByProjectConfigSpec } from '../../domain/task/task-specifications';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { TimeSyncPolicy } from '../../domain/timetracking/time-sync-policy';
import type { GitHubError, GitHubPort } from '../ports/github';
import type { TimeSyncStateStore } from '../ports/time-sync-state';
import { loadConfig } from './github-projects';

export interface PushSummary {
	/** Tasks whose time was written to GitHub. */
	readonly pushed: number;
	/** Tasks with nothing to push (no change, change below the minimum, timer running...). */
	readonly skipped: number;
}

/**
 * Pushes the tracked time of a Project's tasks to its time custom field. There
 * is no queue: each run recomputes, with `TimeSyncPolicy`, every task's total
 * (GitHub baseline + Nexus time) and compares it with the last value pushed.
 * Since the absolute total is written, retrying is idempotent and a partial
 * failure is fixed by the next sync.
 *
 * Only tasks whose baseline was recorded by the pull are pushed: without it,
 * Nexus doesn't know what the field already held and could wipe it.
 */
export class PushTimeSpent {
	constructor(
		private readonly github: GitHubPort,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly timeSync: TimeSyncStateStore,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string): AsyncResult<PushSummary, ValidationError | NotFoundError | StorageError | GitHubError> {
		const loaded = await loadConfig(this.configs, configId);
		if (loaded.isErr()) return err(loaded.error);
		const config = loaded.value;
		const fieldId = config.fieldMapping.timeSpentFieldId;
		if (fieldId === null) return ok({ pushed: 0, skipped: 0 });
		const policy = TimeSyncPolicy.create(config.timeSync);
		if (policy.isErr()) return err(policy.error);

		const tasks = await this.tasks.findMatching(new ByProjectConfigSpec(config.id.value));
		if (tasks.isErr()) return err(tasks.error);
		const states = await this.timeSync.load(tasks.value.map((t) => t.id));
		if (states.isErr()) return err(states.error);
		const allEntries = await this.timeEntries.findByTasks(tasks.value.map((t) => t.id));
		if (allEntries.isErr()) return err(allEntries.error);

		let pushed = 0;
		let skipped = 0;
		for (const task of tasks.value) {
			const state = states.value.get(task.id.value);
			const itemId = task.github?.projectItemId ?? null;
			if (state === undefined || itemId === null) {
				skipped++;
				continue;
			}
			const decision = policy.value.decide({
				entries: allEntries.value.get(task.id.value) ?? [],
				now: this.clock.now(),
				baselineMinutes: state.baselineMinutes,
				lastSyncedFieldValue: state.lastSyncedFieldValue
			});
			if (decision.kind === 'skip') {
				skipped++;
				continue;
			}
			const written = await this.github.setItemNumberField(config.project.nodeId, itemId, fieldId, decision.fieldValue);
			if (written.isErr()) return err(written.error);
			const saved = await this.timeSync.recordPushed(task.id, decision.fieldValue, decision.roundedMinutes, this.clock.now());
			if (saved.isErr()) return err(saved.error);
			pushed++;
		}
		return ok({ pushed, skipped });
	}
}
