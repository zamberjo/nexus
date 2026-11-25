import type { AsyncResult } from '#core/shared/result';
import type { StorageError } from '#core/shared/errors';
import { TauriSqlDatabase } from '../persistence/sqlite/tauri-sql-database';
import { CryptoIds } from '../system/crypto-ids';
import { SystemClock } from '../system/system-clock';
import { createNexus, type Nexus } from './container';

/** Nexus de escritorio: SQLite del shell de Tauri, reloj del sistema y UUIDs. */
export function createDesktopNexus(): AsyncResult<Nexus, StorageError> {
	return createNexus({ db: new TauriSqlDatabase(), clock: new SystemClock(), ids: new CryptoIds() });
}
