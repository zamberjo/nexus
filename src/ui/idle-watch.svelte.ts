import { nexus } from './nexus';
import { preferences } from './preferences.svelte';
import { ACTIVE, observeIdle, type IdlePeriod, type IdleWatchState } from './idle-watch';

/** Rato sin actividad pendiente de resolver (lo enseña `IdlePrompt`) y si el escritorio dice la inactividad. */
export const idle = $state<{ pending: IdlePeriod | null; available: boolean | null }>({ pending: null, available: null });

const POLL_MS = 2_000;

/**
 * Pregunta al sistema cada 2 s cuánto lleva sin actividad. Cuando el usuario
 * vuelve tras más minutos de los que dice la preferencia, deja el rato en
 * `idle.pending`. Devuelve cómo pararlo.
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
