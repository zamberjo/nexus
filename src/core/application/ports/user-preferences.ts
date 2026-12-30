import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** List density: one line per task, or two with more detail. */
export type Density = 'compact' | 'comfortable';
export const DENSITIES: readonly Density[] = ['compact', 'comfortable'];

/** Lists that can have their own density. */
export type DensityView = 'today' | 'inbox' | 'github';
export const DENSITY_VIEWS: readonly DensityView[] = ['today', 'inbox', 'github'];

/** App usage preferences (`app_settings` on desktop). */
export interface UserPreferences {
	/** One-click estimates, in minutes, ascending. */
	readonly estimatePresetsMinutes: readonly number[];
	/** Stop the running timer when the app closes. */
	readonly stopTimerOnClose: boolean;
	/** Minutes without mouse or keyboard after which the app asks what to do with that time; `null` = never ask. */
	readonly idleAfterMinutes: number | null;
	/** Show the columns excluded from sync in the Kanban too. */
	readonly showExcludedColumns: boolean;
	readonly hideOthersDrafts: boolean;
	/** Desktop notification for new mentions and review requests. */
	readonly notifyUrgent: boolean;
	/** Desktop notification when someone changes the description of one of your tasks. */
	readonly notifyDescriptions: boolean;
	/** Density of every list (or of those without their own). */
	readonly density: Density;
	/** Each list remembers its own density; otherwise all use `density`. */
	readonly densityPerView: boolean;
	/** Density chosen in each list; only used with `densityPerView`. */
	readonly viewDensities: Readonly<Partial<Record<DensityView, Density>>>;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
	estimatePresetsMinutes: [60, 120, 240, 360, 480],
	stopTimerOnClose: true,
	idleAfterMinutes: 10,
	showExcludedColumns: false,
	hideOthersDrafts: false,
	notifyUrgent: true,
	notifyDescriptions: true,
	density: 'compact',
	densityPerView: true,
	viewDensities: {}
};

/** Density a list is rendered with. */
export function densityFor(preferences: UserPreferences, view: DensityView): Density {
	return (preferences.densityPerView ? preferences.viewDensities[view] : undefined) ?? preferences.density;
}

export interface UserPreferencesPort {
	/** With nothing stored (or missing fields), the values of `DEFAULT_PREFERENCES`. */
	load(): AsyncResult<UserPreferences, StorageError>;
	save(preferences: UserPreferences): AsyncResult<void, StorageError>;
}
