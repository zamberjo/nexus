import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** `system` follows the operating system theme. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Appearance preferences (`app_settings` on desktop). */
export interface AppearanceSettingsPort {
	theme(): AsyncResult<ThemePreference, StorageError>;
	setTheme(theme: ThemePreference): AsyncResult<void, StorageError>;
}
