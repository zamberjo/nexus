/**
 * Detecta, muestra a muestra, que el usuario se fue y ha vuelto. Cada muestra
 * dice cuánto lleva el sistema sin actividad. Al pasar del umbral se anota
 * desde cuándo (ahora − inactividad); cuando vuelve a haber actividad, el rato
 * inactivo va de ese momento hasta la última actividad.
 */
export interface IdleWatchState {
	/** Desde cuándo está ausente (epoch ms), o `null` si está activo. */
	readonly awaySinceEpochMs: number | null;
}

export interface IdleSample {
	readonly nowEpochMs: number;
	/** `null`: el escritorio no dice la inactividad. */
	readonly idleMs: number | null;
}

export interface IdlePeriod {
	readonly fromEpochMs: number;
	readonly toEpochMs: number;
}

export const ACTIVE: IdleWatchState = { awaySinceEpochMs: null };

export function observeIdle(state: IdleWatchState, sample: IdleSample, thresholdMs: number): { state: IdleWatchState; returned: IdlePeriod | null } {
	if (sample.idleMs === null) return { state, returned: null };
	if (sample.idleMs >= thresholdMs) {
		return { state: { awaySinceEpochMs: state.awaySinceEpochMs ?? sample.nowEpochMs - sample.idleMs }, returned: null };
	}
	if (state.awaySinceEpochMs === null) return { state, returned: null };
	return { state: ACTIVE, returned: { fromEpochMs: state.awaySinceEpochMs, toEpochMs: sample.nowEpochMs - sample.idleMs } };
}
