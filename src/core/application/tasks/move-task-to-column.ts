import { err, ok, type AsyncResult } from '../../shared/result';
import { ValidationError, type NotFoundError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { TaskNotInProjectError } from '../../domain/task/errors';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import { loadConfig } from '../github/github-projects';
import { loadTask } from '../loaders';

export interface MoveTaskToColumnInput {
	readonly taskId: string;
	/** Opción del campo Status del Project de la tarea. */
	readonly optionId: string;
}

/**
 * Mueve una tarea a otra columna de su Project. El cambio es local y la
 * siguiente sincronización lo sube a GitHub.
 */
export class MoveTaskToColumn {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort
	) {}

	async execute(
		input: MoveTaskToColumnInput
	): AsyncResult<Task, ValidationError | StorageError | NotFoundError | TaskNotInProjectError> {
		const loaded = await loadTask(this.tasks, input.taskId);
		if (loaded.isErr()) return err(loaded.error);
		const configId = loaded.value.github?.projectConfigId ?? null;
		if (configId === null) return err(new TaskNotInProjectError(loaded.value.id.value));
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const column = config.value.columnFor(input.optionId);
		if (column === null) return err(new ValidationError('optionId', `is not a column of project ${config.value.project.title}`));

		const moved = loaded.value.moveToColumn(column, this.clock.now());
		if (moved.isErr()) return err(moved.error);
		if (moved.value === loaded.value) return ok(moved.value);
		const saved = await this.tasks.update(moved.value);
		return saved.isErr() ? err(saved.error) : ok(moved.value.clearEvents());
	}
}
