import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** `system` follows the operating system theme. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export const LANGUAGES = ['es', 'en', 'pt', 'it', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];
/** `system` follows the operating system language. */
export type LanguagePreference = 'system' | Language;

/** Appearance preferences (`app_settings` on desktop). */
export interface AppearanceSettingsPort {
	theme(): AsyncResult<ThemePreference, StorageError>;
	setTheme(theme: ThemePreference): AsyncResult<void, StorageError>;
	language(): AsyncResult<LanguagePreference, StorageError>;
	setLanguage(language: LanguagePreference): AsyncResult<void, StorageError>;
}
