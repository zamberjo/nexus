import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** Inactividad del sistema (sin ratón ni teclado), según el escritorio. */
export interface SystemIdlePort {
	/** Milisegundos sin actividad; `null` si este escritorio no lo dice. */
	idleMs(): AsyncResult<number | null, StorageError>;
}
