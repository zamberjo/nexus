import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** Todos los datos que la app guarda en este equipo (fuera del llavero). */
export interface LocalDataPort {
	/** Lo borra todo y deja la app como recién instalada. */
	wipe(): AsyncResult<void, StorageError>;
}
