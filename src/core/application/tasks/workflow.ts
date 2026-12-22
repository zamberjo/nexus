import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { Instant } from '../../shared/time';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { ProjectWorkflow } from '../../domain/project/github-project-config';
import type { Task } from '../../domain/task/task';
import { loadConfig } from '../github/github-projects';

export type WorkflowStep = 'start' | 'complete' | 'reopen';

/** The rule of a project's workflow for each step. */
const RULE = { start: 'onStartTimerOptionId', complete: 'onCompleteOptionId', reopen: 'onReopenOptionId' } as const satisfies Record<WorkflowStep, keyof ProjectWorkflow>;

/**
 * Moves the task to the column its project's workflow assigns to a step
 * (starting the timer, completing it or reopening it). Returns the moved task, unsaved, or
 * the same task if there is no rule, it doesn't apply or the task is local.
 *
 * Starting only moves forward: a task already in that column or a later one
 * (e.g. in review) does not go back.
 */
export async function moveByWorkflow(
	task: Task,
	step: WorkflowStep,
	configs: GitHubProjectConfigRepository,
	at: Instant
): AsyncResult<Task, StorageError | NotFoundError | ValidationError> {
	const configId = task.github?.projectConfigId ?? null;
	if (configId === null) return ok(task);
	const config = await loadConfig(configs, configId);
	if (config.isErr()) return err(config.error);
	const column = config.value.columnFor(config.value.workflow[RULE[step]]);
	if (column === null) return ok(task);
	if (step === 'start' && config.value.columnIndex(task.kanbanColumn?.optionId ?? null) >= config.value.columnIndex(column.optionId)) return ok(task);
	return ok(task.moveToColumn(column, at).unwrapOr(task));
}

export interface ConfigureProjectWorkflowInput extends ProjectWorkflow {
	readonly roundingIncrementMinutes: number;
	readonly minimumDeltaMinutes: number;
}

/** Changes a project's workflow and how its time is uploaded to GitHub. */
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
				workflow: { onStartTimerOptionId: input.onStartTimerOptionId, onCompleteOptionId: input.onCompleteOptionId, onReopenOptionId: input.onReopenOptionId },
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
