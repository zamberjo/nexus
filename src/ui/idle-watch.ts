/**
 * Detects, sample by sample, that the user left and came back. Each sample
 * says how long the system has been idle. Crossing the threshold records
 * since when (now − idle time); when there is activity again, the idle period
 * runs from that moment to the last activity.
 */
export interface IdleWatchState {
	/** Since when the user is away (epoch ms), or `null` if active. */
	readonly awaySinceEpochMs: number | null;
}

export interface IdleSample {
	readonly nowEpochMs: number;
	/** `null`: the desktop does not report idle time. */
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
