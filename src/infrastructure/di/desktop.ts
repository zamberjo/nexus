import type { AsyncResult } from '#core/shared/result';
import type { StorageError } from '#core/shared/errors';
import { TauriGraphQLTransport } from '../github/tauri-graphql-transport';
import { TauriSqlDatabase } from '../persistence/sqlite/tauri-sql-database';
import { TauriSecureCredentials } from '../secrets/tauri-secure-credentials';
import { CryptoIds } from '../system/crypto-ids';
import { SystemClock } from '../system/system-clock';
import { createNexus, type Nexus } from './container';
import { TauriExternalBrowser } from '../desktop/tauri-external-browser';
import { TauriSystemIdle } from '../desktop/tauri-system-idle';
import { TauriAppUpdates } from '../updates/tauri-app-updates';

/** Desktop Nexus: SQLite, keychain and GitHub through the Tauri shell; system clock and UUIDs. */
export function createDesktopNexus(): AsyncResult<Nexus, StorageError> {
	return createNexus({
		db: new TauriSqlDatabase(),
		clock: new SystemClock(),
		ids: new CryptoIds(),
		credentials: new TauriSecureCredentials(),
		graphql: new TauriGraphQLTransport(),
		browser: new TauriExternalBrowser(),
		idle: new TauriSystemIdle(),
		updates: new TauriAppUpdates()
	});
}
