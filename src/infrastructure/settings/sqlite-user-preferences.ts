import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { DENSITIES, DENSITY_VIEWS, DEFAULT_PREFERENCES, type Density, type UserPreferences, type UserPreferencesPort } from '#core/application/ports/user-preferences';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const KEY = 'ui.preferences';

/**
 * Usage preferences in `app_settings` as a single JSON value. Anything missing
 * (or of the wrong type) reads as its default, so a new app version can add
 * preferences without a migration.
 */
export class SqliteUserPreferences implements UserPreferencesPort {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async load(): AsyncResult<UserPreferences, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [KEY]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (raw === undefined) return ok(DEFAULT_PREFERENCES);
		let stored: Record<string, unknown>;
		try {
			const parsed: unknown = JSON.parse(String(raw));
			if (typeof parsed !== 'object' || parsed === null) return err(new StorageError(`invalid setting ${KEY}`));
			stored = parsed as Record<string, unknown>;
		} catch {
			return err(new StorageError(`invalid setting ${KEY}: not JSON`));
		}
		const presets = stored['estimatePresetsMinutes'];
		const stop = stored['stopTimerOnClose'];
		const idle = stored['idleAfterMinutes'];
		const showExcluded = stored['showExcludedColumns'];
		const hideDrafts = stored['hideOthersDrafts'];
		const notifyUrgent = stored['notifyUrgent'];
		const notifyDescriptions = stored['notifyDescriptions'];
		const isDensity = (d: unknown): d is Density => DENSITIES.includes(d as Density);
		const views = stored['viewDensities'];
		const viewDensities =
			typeof views === 'object' && views !== null
				? Object.fromEntries(Object.entries(views).filter(([view, d]) => DENSITY_VIEWS.includes(view as never) && isDensity(d)))
				: DEFAULT_PREFERENCES.viewDensities;
		return ok({
			estimatePresetsMinutes:
				Array.isArray(presets) && presets.length > 0 && presets.every((m) => Number.isInteger(m) && m > 0) ? (presets as number[]) : DEFAULT_PREFERENCES.estimatePresetsMinutes,
			stopTimerOnClose: typeof stop === 'boolean' ? stop : DEFAULT_PREFERENCES.stopTimerOnClose,
			idleAfterMinutes: idle === null || (Number.isInteger(idle) && (idle as number) > 0) ? (idle as number | null) : DEFAULT_PREFERENCES.idleAfterMinutes,
			showExcludedColumns: typeof showExcluded === 'boolean' ? showExcluded : DEFAULT_PREFERENCES.showExcludedColumns,
			hideOthersDrafts: typeof hideDrafts === 'boolean' ? hideDrafts : DEFAULT_PREFERENCES.hideOthersDrafts,
			notifyUrgent: typeof notifyUrgent === 'boolean' ? notifyUrgent : DEFAULT_PREFERENCES.notifyUrgent,
			notifyDescriptions: typeof notifyDescriptions === 'boolean' ? notifyDescriptions : DEFAULT_PREFERENCES.notifyDescriptions,
			density: isDensity(stored['density']) ? stored['density'] : DEFAULT_PREFERENCES.density,
			densityPerView: typeof stored['densityPerView'] === 'boolean' ? stored['densityPerView'] : DEFAULT_PREFERENCES.densityPerView,
			viewDensities
		});
	}

	async save(preferences: UserPreferences): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
				      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
				params: [KEY, JSON.stringify(preferences), this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
