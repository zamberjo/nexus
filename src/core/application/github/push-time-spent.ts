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
	/** Tareas cuyo tiempo se ha escrito en GitHub. */
	readonly pushed: number;
	/** Tareas sin nada que subir (sin cambios, cambio menor que el mínimo, cronómetro en marcha...). */
	readonly skipped: number;
}

/**
 * Sube el tiempo imputado de las tareas de un Project a su Custom Field de
 * tiempo. No hay cola: cada vez recalcula, con `TimeSyncPolicy`, el total de
 * cada tarea (base de GitHub + tiempo de Nexus) y lo compara con el último
 * valor subido. Como se escribe el total absoluto, repetir es idempotente y
 * un fallo a medias se arregla en la siguiente sincronización.
 *
 * Solo se suben tareas con base anotada por la descarga: sin ella, Nexus no
 * sabe cuánto tenía ya el campo y podría borrarlo.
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
