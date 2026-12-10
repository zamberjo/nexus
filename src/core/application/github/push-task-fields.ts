import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByProjectConfigSpec } from '../../domain/task/task-specifications';
import { TimeSyncPolicy } from '../../domain/timetracking/time-sync-policy';
import type { GitHubError, GitHubPort } from '../ports/github';
import type { RemoteFieldsStore } from '../ports/remote-fields';
import { loadConfig } from './github-projects';

/**
 * Sube a GitHub la columna y la estimación que se han cambiado en Nexus.
 * Compara cada tarea con la referencia de `RemoteFieldsStore` (lo último en
 * lo que coincidían) y, tras escribir, mueve la referencia. Igual que con el
 * tiempo, no hay cola: lo pendiente se recalcula en cada sincronización, y
 * se ejecuta después de la descarga, que ya ha resuelto quién gana.
 *
 * Devuelve cuántos campos ha escrito.
 */
export class PushTaskFields {
	constructor(
		private readonly github: GitHubPort,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly tasks: TaskRepository,
		private readonly remoteFields: RemoteFieldsStore,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string): AsyncResult<number, ValidationError | NotFoundError | StorageError | GitHubError> {
		const loaded = await loadConfig(this.configs, configId);
		if (loaded.isErr()) return err(loaded.error);
		const config = loaded.value;
		const { statusFieldId, estimateFieldId } = config.fieldMapping;
		const policy = TimeSyncPolicy.create(config.timeSync);
		if (policy.isErr()) return err(policy.error);

		const tasks = await this.tasks.findMatching(new ByProjectConfigSpec(config.id.value));
		if (tasks.isErr()) return err(tasks.error);
		const references = await this.remoteFields.load(tasks.value.map((t) => t.id));
		if (references.isErr()) return err(references.error);

		let written = 0;
		for (const task of tasks.value) {
			const reference = references.value.get(task.id.value);
			const itemId = task.github?.projectItemId ?? null;
			if (reference === undefined || itemId === null) continue;
			let next = reference;

			const optionId = task.kanbanColumn?.optionId ?? null;
			if (optionId !== null && optionId !== reference.statusOptionId) {
				const moved = await this.github.setItemSingleSelectField(config.project.nodeId, itemId, statusFieldId, optionId);
				if (moved.isErr()) return err(moved.error);
				next = { ...next, statusOptionId: optionId };
				written++;
			}

			const estimate = task.estimate?.minutes ?? null;
			if (estimateFieldId !== null && estimate !== reference.estimateMinutes) {
				const sent =
					estimate === null
						? await this.github.clearItemField(config.project.nodeId, itemId, estimateFieldId)
						: await this.github.setItemNumberField(config.project.nodeId, itemId, estimateFieldId, policy.value.toFieldValue(estimate));
				if (sent.isErr()) return err(sent.error);
				next = { ...next, estimateMinutes: estimate };
				written++;
			}

			// Prioridad: se sube si el nivel local ya no es el de la opción de referencia.
			const priorityFieldId = config.priority.fieldId;
			if (priorityFieldId !== null && config.priorityLevelOf(reference.priorityOptionId) !== (task.priority.level === 'none' ? null : task.priority.level)) {
				const optionId = config.priorityOptionFor(task.priority.level);
				const sent =
					optionId === null
						? await this.github.clearItemField(config.project.nodeId, itemId, priorityFieldId)
						: await this.github.setItemSingleSelectField(config.project.nodeId, itemId, priorityFieldId, optionId);
				if (sent.isErr()) return err(sent.error);
				next = { ...next, priorityOptionId: optionId };
				written++;
			}

			if (next !== reference) {
				const saved = await this.remoteFields.save(task.id, next, this.clock.now());
				if (saved.isErr()) return err(saved.error);
			}
		}
		return ok(written);
	}
}
