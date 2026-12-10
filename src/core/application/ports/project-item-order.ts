import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/**
 * Orden manual de las tarjetas en el Project de GitHub (ids de item, de
 * arriba abajo), tal como lo dejó la última descarga. El Kanban lo usa para
 * ordenar como GitHub.
 */
export interface ProjectItemOrderStore {
	/** Vacío si aún no se ha descargado. */
	load(configId: string): AsyncResult<readonly string[], StorageError>;
	save(configId: string, itemIds: readonly string[]): AsyncResult<void, StorageError>;
}
