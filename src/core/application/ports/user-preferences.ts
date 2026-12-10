import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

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
}

export const DEFAULT_PREFERENCES: UserPreferences = {
	estimatePresetsMinutes: [60, 120, 240, 360, 480],
	stopTimerOnClose: true,
	idleAfterMinutes: 10,
	showExcludedColumns: false
};

export interface UserPreferencesPort {
	/** Sin nada guardado (o con campos que faltan), los de `DEFAULT_PREFERENCES`. */
	load(): AsyncResult<UserPreferences, StorageError>;
	save(preferences: UserPreferences): AsyncResult<void, StorageError>;
}
