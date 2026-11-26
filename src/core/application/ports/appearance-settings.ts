import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** Tema de la interfaz. `system` sigue al del sistema operativo. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Preferencias de aspecto (en `app_settings` en el escritorio). */
export interface AppearanceSettingsPort {
	theme(): AsyncResult<ThemePreference, StorageError>;
	setTheme(theme: ThemePreference): AsyncResult<void, StorageError>;
}
