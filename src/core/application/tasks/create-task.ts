import { err, ok, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import type { Task } from '../../domain/task/task';
import type { NewTaskInput, TaskFactory } from '../../domain/task/task-factory';
import type { TaskRepository } from '../../domain/task/task-repository';

/** Alta de una tarea local desde el quick-add o la Command Palette. */
export class CreateTask {
	constructor(
		private readonly factory: TaskFactory,
		private readonly tasks: TaskRepository
	) {}

	async execute(input: NewTaskInput): AsyncResult<Task, ValidationError | StorageError> {
		const task = this.factory.create(input);
		if (task.isErr()) return err(task.error);
		const saved = await this.tasks.create(task.value);
		return saved.isErr() ? err(saved.error) : ok(task.value.clearEvents());
	}
}
