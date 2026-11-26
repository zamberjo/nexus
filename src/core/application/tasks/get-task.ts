import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import { loadTask } from '../loaders';

/** Una tarea por id (detalle de tarea). */
export class GetTask {
	constructor(private readonly tasks: TaskRepository) {}

	execute(taskId: string): AsyncResult<Task, ValidationError | StorageError | NotFoundError> {
		return loadTask(this.tasks, taskId);
	}
}
