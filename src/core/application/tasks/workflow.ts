import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { Instant } from '../../shared/time';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { ProjectWorkflow } from '../../domain/project/github-project-config';
import type { Task } from '../../domain/task/task';
import { loadConfig } from '../github/github-projects';

/**
 * Columna a la que el flujo de trabajo del Project de la tarea la lleva en un
 * paso (iniciar el cronómetro o completarla). Devuelve la tarea movida, sin
 * guardar, o la misma si no hay regla, no aplica o la tarea es local.
 *
 * Al iniciar solo avanza: una tarea que ya está en esa columna o en una
 * posterior (p. ej. en revisión) no vuelve atrás.
 */
export async function moveByWorkflow(
	task: Task,
	step: 'start' | 'complete',
	configs: GitHubProjectConfigRepository,
	at: Instant
): AsyncResult<Task, StorageError | NotFoundError | ValidationError> {
	const configId = task.github?.projectConfigId ?? null;
	if (configId === null) return ok(task);
	const config = await loadConfig(configs, configId);
	if (config.isErr()) return err(config.error);
	const target = step === 'start' ? config.value.workflow.onStartTimerOptionId : config.value.workflow.onCompleteOptionId;
	const column = config.value.columnFor(target);
	if (column === null) return ok(task);
	if (step === 'start' && config.value.columnIndex(task.kanbanColumn?.optionId ?? null) >= config.value.columnIndex(column.optionId)) return ok(task);
	return ok(task.moveToColumn(column, at).unwrapOr(task));
}

export interface ConfigureProjectWorkflowInput extends ProjectWorkflow {
	readonly roundingIncrementMinutes: number;
	readonly minimumDeltaMinutes: number;
}

/** Cambia el flujo de trabajo de un Project y cómo se sube su tiempo a GitHub. */
export class ConfigureProjectWorkflow {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string, input: ConfigureProjectWorkflowInput): AsyncResult<void, ValidationError | StorageError | NotFoundError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const changed = config.value.configureWorkflow(
			{
				workflow: { onStartTimerOptionId: input.onStartTimerOptionId, onCompleteOptionId: input.onCompleteOptionId },
				roundingIncrementMinutes: input.roundingIncrementMinutes,
				minimumDeltaMinutes: input.minimumDeltaMinutes
			},
			this.clock.now()
		);
		if (changed.isErr()) return err(changed.error);
		if (changed.value === config.value) return ok(undefined);
		return this.configs.update(changed.value);
	}
}
