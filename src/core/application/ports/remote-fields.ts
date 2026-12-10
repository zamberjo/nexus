import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../../domain/task/task-id';

/** Columna, estimación y estado de la issue en los que GitHub y Nexus coincidían por última vez para una tarea. */
export interface RemoteFields {
	readonly statusOptionId: string | null;
	readonly estimateMinutes: number | null;
	/** ¿Estaba cerrada la issue? `null`: no se sabe (referencias de antes de guardarlo). */
	readonly issueClosed: boolean | null;
	/** Opción del campo de prioridad del Project; `null` si no tiene o el Project no usa prioridad. */
	readonly priorityOptionId: string | null;
}

export interface RemoteFieldsStore {
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, RemoteFields>, StorageError>;
	save(taskId: TaskId, fields: RemoteFields, at: Instant): AsyncResult<void, StorageError>;
}
