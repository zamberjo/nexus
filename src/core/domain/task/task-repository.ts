import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { Specification } from '../../shared/specification';
import type { GitHubIssueId } from './github-refs';
import type { Task } from './task';
import type { TaskId } from './task-id';

/**
 * Puerto de persistencia de tareas. Habla solo en entidades de dominio.
 * `create` y `update` son explícitos: actualizar una tarea inexistente es un
 * `NotFoundError`, nunca un alta silenciosa.
 */
export interface TaskRepository {
	create(task: Task): AsyncResult<void, StorageError>;
	update(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/** `null` si no existe. */
	findById(id: TaskId): AsyncResult<Task | null, StorageError>;
	findByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError>;
	/** El adaptador SQLite traduce las especificaciones conocidas a SQL y filtra el resto en memoria. */
	findMatching(spec: Specification<Task>): AsyncResult<readonly Task[], StorageError>;
}
