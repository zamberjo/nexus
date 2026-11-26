import { err, type AsyncResult } from '../../shared/result';
import { ValidationError, type StorageError } from '../../shared/errors';
import { THEME_PREFERENCES, type AppearanceSettingsPort, type ThemePreference } from '../ports/appearance-settings';

/** Tema elegido por el usuario; `system` si nunca ha elegido. */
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
