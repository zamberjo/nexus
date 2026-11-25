import { err, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import { SearchQuery } from '../../domain/task/search-query';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';

/** Búsqueda instantánea de la Command Palette (`#42`, `pr:7`, `repo:`, `status:`, texto). */
export class SearchTasks {
	constructor(private readonly tasks: TaskRepository) {}

	async execute(raw: string): AsyncResult<readonly Task[], ValidationError | StorageError> {
		const query = SearchQuery.parse(raw);
		if (query.isErr()) return err(query.error);
		return this.tasks.findMatching(query.value.toSpecification());
	}
}
