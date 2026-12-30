import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { LANGUAGES, THEME_PREFERENCES, type AppearanceSettingsPort, type LanguagePreference, type ThemePreference } from '#core/application/ports/appearance-settings';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const THEME_KEY = 'ui.theme';
const LANGUAGE_KEY = 'ui.language';

/** UI theme and language in `app_settings`. With no row, `system`. */
export class SqliteAppearanceSettings implements AppearanceSettingsPort {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	theme(): AsyncResult<ThemePreference, StorageError> {
		return this.read(THEME_KEY, THEME_PREFERENCES);
	}

	setTheme(theme: ThemePreference): AsyncResult<void, StorageError> {
		return this.write(THEME_KEY, theme);
	}

	language(): AsyncResult<LanguagePreference, StorageError> {
		return this.read(LANGUAGE_KEY, ['system', ...LANGUAGES]);
	}

	setLanguage(language: LanguagePreference): AsyncResult<void, StorageError> {
		return this.write(LANGUAGE_KEY, language);
	}

	private async read<T extends string>(key: string, accepted: readonly (T | 'system')[]): AsyncResult<T | 'system', StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [key]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok('system');
		const parsed: unknown = typeof raw === 'string' ? safeParse(raw) : null;
		const value = accepted.find((v) => v === parsed);
		return value === undefined ? err(new StorageError(`invalid setting ${key}`)) : ok(value);
	}

	private async write(key: string, value: string): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [key, JSON.stringify(value), this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}

function safeParse(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
