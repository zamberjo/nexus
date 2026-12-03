import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { Specification } from '../../shared/specification';
import type { Instant } from '../../shared/time';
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
	/**
	 * `update` solo si nadie la ha cambiado desde que se leyó (su `updatedAt`
	 * sigue siendo `readAt`). Devuelve `false`, sin escribir, si sí: lo usa la
	 * sincronización, que corre en segundo plano, para no pisar un cambio que el
	 * usuario hace mientras tanto.
	 */
	updateIfUnchanged(task: Task, readAt: Instant): AsyncResult<boolean, StorageError>;
	/** `null` si no existe. */
	findById(id: TaskId): AsyncResult<Task | null, StorageError>;
	findByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError>;
	/** Guarda la tarea quitada (la instancia de `remove()`) como tombstone: deja de existir para el resto de métodos. */
	remove(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/** Tarea de esa issue quitada con `remove`, o `null`. */
	findRemovedByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError>;
	/** Recupera una tarea quitada (la instancia de `restore()`), con sus cambios. */
	restore(task: Task): AsyncResult<void, StorageError | NotFoundError>;
	/** El adaptador SQLite traduce las especificaciones conocidas a SQL y filtra el resto en memoria. */
	findMatching(spec: Specification<Task>): AsyncResult<readonly Task[], StorageError>;
}
