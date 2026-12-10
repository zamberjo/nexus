import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** Densidad de las listas: una línea por tarea o dos con más detalle. */
export type Density = 'compact' | 'comfortable';
export const DENSITIES: readonly Density[] = ['compact', 'comfortable'];

/** Listas que pueden tener su propia densidad. */
export type DensityView = 'today' | 'inbox' | 'github';
export const DENSITY_VIEWS: readonly DensityView[] = ['today', 'inbox', 'github'];

/** Preferencias de uso de la app (en `app_settings` en el escritorio). */
export interface UserPreferences {
	/** Estimaciones que se eligen con un clic, en minutos y de menor a mayor. */
	readonly estimatePresetsMinutes: readonly number[];
	/** Al cerrar la app, parar el cronómetro en marcha. */
	readonly stopTimerOnClose: boolean;
	/** Minutos sin ratón ni teclado tras los que se pregunta qué hacer con ese rato; `null` = no preguntar. */
	readonly idleAfterMinutes: number | null;
	/** En el Kanban, enseñar también las columnas excluidas de la sincronización. */
	readonly showExcludedColumns: boolean;
	/** Densidad de todas las listas (o de las que no tienen la suya). */
	readonly density: Density;
	/** Cada lista recuerda su densidad; si no, todas usan `density`. */
	readonly densityPerView: boolean;
	/** La densidad elegida en cada lista; solo cuenta con `densityPerView`. */
	readonly viewDensities: Readonly<Partial<Record<DensityView, Density>>>;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
	estimatePresetsMinutes: [60, 120, 240, 360, 480],
	stopTimerOnClose: true,
	idleAfterMinutes: 10,
	showExcludedColumns: false,
	density: 'compact',
	densityPerView: true,
	viewDensities: {}
};

/** Densidad con la que se pinta una lista. */
export function densityFor(preferences: UserPreferences, view: DensityView): Density {
	return (preferences.densityPerView ? preferences.viewDensities[view] : undefined) ?? preferences.density;
}

export interface UserPreferencesPort {
	/** Sin nada guardado (o con campos que faltan), los de `DEFAULT_PREFERENCES`. */
	load(): AsyncResult<UserPreferences, StorageError>;
	save(preferences: UserPreferences): AsyncResult<void, StorageError>;
}
