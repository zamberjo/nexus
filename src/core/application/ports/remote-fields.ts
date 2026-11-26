import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../../domain/task/task-id';

/** Columna y estimación en las que GitHub y Nexus coincidían por última vez para una tarea. */
export interface RemoteFields {
	readonly statusOptionId: string | null;
	readonly estimateMinutes: number | null;
}

export interface RemoteFieldsStore {
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, RemoteFields>, StorageError>;
	save(taskId: TaskId, fields: RemoteFields, at: Instant): AsyncResult<void, StorageError>;
}
