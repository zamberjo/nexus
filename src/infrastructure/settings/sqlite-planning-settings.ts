import { err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import type { AutoScheduleConfig } from '#core/domain/planning/daily-auto-schedule-policy';
import { DurationMinutes } from '#core/domain/timetracking/duration-minutes';
import type { PlanningSettingsPort } from '#core/application/ports/planning-settings';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';

const CAPACITY_KEY = 'planning.default_capacity_minutes';
const AUTO_SCHEDULE_KEY = 'planning.auto_schedule';

/** Lee las preferencias de planificación de `app_settings` (JSON validado por el esquema). */
export class SqlitePlanningSettings implements PlanningSettingsPort {
	constructor(private readonly db: SqlDatabase) {}

	async defaultCapacity(): AsyncResult<DailyCapacity, StorageError> {
		const value = await this.read(CAPACITY_KEY);
		if (value.isErr()) return err(value.error);
		return typeof value.value === 'number'
			? DailyCapacity.of(value.value).mapErr((e) => invalid(CAPACITY_KEY, e.message))
			: err(invalid(CAPACITY_KEY, 'expected a number of minutes'));
	}

	async autoScheduleConfig(): AsyncResult<AutoScheduleConfig, StorageError> {
		const value = await this.read(AUTO_SCHEDULE_KEY);
		return value.andThen(parseAutoSchedule);
	}

	private async read(key: string): AsyncResult<unknown, StorageError> {
		const rows = await this.db.select('SELECT value FROM app_settings WHERE key = ?', [key]);
		if (rows.isErr()) return err(rows.error);
		const raw = rows.value[0]?.['value'];
		if (typeof raw !== 'string') return err(invalid(key, 'setting is missing'));
		try {
			return ok(JSON.parse(raw) as unknown);
		} catch {
			return err(invalid(key, 'value is not JSON'));
		}
	}
}

function parseAutoSchedule(value: unknown): Result<AutoScheduleConfig, StorageError> {
	if (typeof value !== 'object' || value === null) return err(invalid(AUTO_SCHEDULE_KEY, 'expected an object'));
	const { preferredColumns, excludedColumns, unestimatedFallbackMinutes } = value as Record<string, unknown>;
	if (!isStringArray(preferredColumns) || !isStringArray(excludedColumns)) {
		return err(invalid(AUTO_SCHEDULE_KEY, 'columns must be arrays of strings'));
	}
	if (unestimatedFallbackMinutes === null) {
		return ok({ preferredColumns, excludedColumns, unestimatedFallback: null });
	}
	if (typeof unestimatedFallbackMinutes !== 'number') {
		return err(invalid(AUTO_SCHEDULE_KEY, 'unestimatedFallbackMinutes must be a number or null'));
	}
	return DurationMinutes.of(unestimatedFallbackMinutes)
		.mapErr((e) => invalid(AUTO_SCHEDULE_KEY, e.message))
		.map((fallback) => ({ preferredColumns, excludedColumns, unestimatedFallback: fallback }));
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function invalid(key: string, message: string): StorageError {
	return new StorageError(`invalid setting ${key}: ${message}`);
}
