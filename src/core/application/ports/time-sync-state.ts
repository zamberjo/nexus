import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TaskId } from '../../domain/task/task-id';

/** Estado de la subida del tiempo imputado de una tarea a su Custom Field. */
export interface TimeSyncState {
	/** Minutos que tenía el campo cuando Nexus empezó a seguir la issue. */
	readonly baselineMinutes: number;
	/** Último valor escrito con éxito; `null` si Nexus aún no ha subido nada. */
	readonly lastSyncedFieldValue: number | null;
}

export interface TimeSyncStateStore {
	/** Estado de cada tarea que lo tenga, por id de tarea. */
	load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, TimeSyncState>, StorageError>;
	/** Anota la base si la tarea aún no tiene estado. Si ya lo tiene, no hace nada. */
	recordBaseline(taskId: TaskId, minutes: number): AsyncResult<void, StorageError>;
	recordPushed(taskId: TaskId, fieldValue: number, minutes: number, at: Instant): AsyncResult<void, StorageError>;
}
