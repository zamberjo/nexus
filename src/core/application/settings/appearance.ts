import { err, type AsyncResult } from '../../shared/result';
import { ValidationError, type StorageError } from '../../shared/errors';
import { LANGUAGES, THEME_PREFERENCES, type AppearanceSettingsPort, type LanguagePreference, type ThemePreference } from '../ports/appearance-settings';

/** `system` if the user never picked a theme. */
export class GetThemePreference {
	constructor(private readonly settings: AppearanceSettingsPort) {}

	execute(): AsyncResult<ThemePreference, StorageError> {
		return this.settings.theme();
	}
}

export class SetThemePreference {
	constructor(private readonly settings: AppearanceSettingsPort) {}

	async execute(raw: string): AsyncResult<void, ValidationError | StorageError> {
		const theme = THEME_PREFERENCES.find((t) => t === raw);
		if (theme === undefined) return err(new ValidationError('theme', `must be one of ${THEME_PREFERENCES.join(', ')}`));
		return this.settings.setTheme(theme);
	}
}

/** `system` if the user never picked a language. */
export class GetLanguagePreference {
	constructor(private readonly settings: AppearanceSettingsPort) {}

	execute(): AsyncResult<LanguagePreference, StorageError> {
		return this.settings.language();
	}
}

export class SetLanguagePreference {
	constructor(private readonly settings: AppearanceSettingsPort) {}

	async execute(raw: string): AsyncResult<void, ValidationError | StorageError> {
		const language = (['system', ...LANGUAGES] as const).find((l) => l === raw);
		if (language === undefined) return err(new ValidationError('language', `must be system or one of ${LANGUAGES.join(', ')}`));
		return this.settings.setLanguage(language);
	}
}
