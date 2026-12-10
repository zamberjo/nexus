import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { TaskId } from '../task/task-id';
import type { Instant } from '../../shared/time';
import type { TimeEntry } from './time-entry';
import type { TimeEntryId } from './time-entry-id';

export interface TimeEntryRepository {
	create(entry: TimeEntry): AsyncResult<void, StorageError>;
	update(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError>;
	findById(id: TimeEntryId): AsyncResult<TimeEntry | null, StorageError>;
	/** La entrada con el cronómetro en marcha, si la hay (como mucho una en toda la app). */
	findRunning(): AsyncResult<TimeEntry | null, StorageError>;
	findByTask(taskId: TaskId): AsyncResult<readonly TimeEntry[], StorageError>;
	/** Las de varias tareas en una sola lectura, por id de tarea (las que no tienen ninguna no aparecen). */
	findByTasks(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, readonly TimeEntry[]>, StorageError>;
	/** Milisegundos imputados a cada tarea con tiempo (el cronómetro en marcha cuenta hasta `now`). */
	sumByTask(now: Instant): AsyncResult<ReadonlyMap<string, number>, StorageError>;
	/** La última entrada terminada (la de `ended_at` más reciente), para reanudar tras una pausa. */
	findLatestStopped(): AsyncResult<TimeEntry | null, StorageError>;
	/** Guarda la entrada borrada (la instancia de `remove()`) como tombstone. */
	remove(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError>;
}
