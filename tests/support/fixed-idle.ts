import { ok, type AsyncResult } from '#core/shared/result';
import type { StorageError } from '#core/shared/errors';
import type { SystemIdlePort } from '#core/application/ports/system-idle';

/** Inactividad que fija el test (la real la prueban los e2e con `NEXUS_IDLE_FILE`). */
export class FixedIdle implements SystemIdlePort {
	constructor(public ms: number | null = 0) {}

	async idleMs(): AsyncResult<number | null, StorageError> {
		return ok(this.ms);
	}
}
