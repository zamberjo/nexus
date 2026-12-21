import { nexus } from './nexus';
import { preferences } from './preferences.svelte';
import { ACTIVE, observeIdle, type IdlePeriod, type IdleWatchState } from './idle-watch';

/** Idle period waiting to be resolved (shown by `IdlePrompt`) and whether the desktop reports idle time. */
export const idle = $state<{ pending: IdlePeriod | null; available: boolean | null }>({ pending: null, available: null });

const POLL_MS = 2_000;

/**
 * Asks the system every 2 s how long it has been idle. When the user comes
 * back after more minutes than the preference says, leaves the period in
 * `idle.pending`. Returns how to stop it.
 */
export function startIdleWatch(): () => void {
	let state: IdleWatchState = ACTIVE;
	let busy = false;
	const tick = async () => {
		if (busy) return;
		busy = true;
		try {
			const app = await nexus();
			if (app.isErr()) return;
			const read = await app.value.timer.idle.execute();
			const idleMs = read.isOk() ? read.value : null;
			idle.available = idleMs !== null;
			const minutes = preferences.value.idleAfterMinutes;
			if (minutes === null) {
				state = ACTIVE;
				return;
			}
			const result = observeIdle(state, { nowEpochMs: Date.now(), idleMs }, minutes * 60_000);
			state = result.state;
			if (result.returned !== null && idle.pending === null) idle.pending = result.returned;
		} finally {
			busy = false;
		}
	};
	const timer = setInterval(() => void tick(), POLL_MS);
	void tick();
	return () => clearInterval(timer);
}
