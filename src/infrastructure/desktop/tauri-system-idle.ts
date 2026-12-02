import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { SystemIdlePort } from '#core/application/ports/system-idle';
import type { Invoke } from '../persistence/sqlite/tauri-sql-database';

/** Inactividad del escritorio con el comando `system_idle_ms` de `src-tauri/src/idle.rs`. */
export class TauriSystemIdle implements SystemIdlePort {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	async idleMs(): AsyncResult<number | null, StorageError> {
		try {
			const ms = await this.invoke<number | null>('system_idle_ms', {});
			return ok(typeof ms === 'number' ? ms : null);
		} catch (e) {
			return err(new StorageError(`cannot read system idle time: ${String(e)}`));
		}
	}
}
