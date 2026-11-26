import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { THEME_PREFERENCES, type AppearanceSettingsPort, type ThemePreference } from '#core/application/ports/appearance-settings';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const THEME_KEY = 'ui.theme';

/** Tema de la interfaz en `app_settings`. Sin fila, `system`. */
export class SqliteAppearanceSettings implements AppearanceSettingsPort {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async theme(): AsyncResult<ThemePreference, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [THEME_KEY]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok('system');
		const parsed: unknown = typeof raw === 'string' ? safeParse(raw) : null;
		const theme = THEME_PREFERENCES.find((t) => t === parsed);
		return theme === undefined ? err(new StorageError(`invalid setting ${THEME_KEY}`)) : ok(theme);
	}

	async setTheme(theme: ThemePreference): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [THEME_KEY, JSON.stringify(theme), this.clock.now().epochMs]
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
