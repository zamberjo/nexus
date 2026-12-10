import { err, ok, type AsyncResult, type Result } from '../../shared/result';
import { ValidationError, type StorageError } from '../../shared/errors';
import { DENSITIES, DENSITY_VIEWS, type Density, type DensityView, type UserPreferences, type UserPreferencesPort } from '../ports/user-preferences';

export class GetPreferences {
	constructor(private readonly preferences: UserPreferencesPort) {}

	execute(): AsyncResult<UserPreferences, StorageError> {
		return this.preferences.load();
	}
}

/** Cambios a las preferencias: solo los campos que vienen se tocan. */
export interface PreferencesChange {
	readonly estimatePresetsMinutes?: readonly number[];
	readonly stopTimerOnClose?: boolean;
	readonly idleAfterMinutes?: number | null;
	readonly showExcludedColumns?: boolean;
	readonly density?: Density;
	readonly densityPerView?: boolean;
	readonly viewDensities?: Readonly<Partial<Record<DensityView, Density>>>;
}

const MAX_PRESETS = 8;
const MAX_PRESET_MINUTES = 24 * 60;
const MAX_IDLE_MINUTES = 240;

/**
 * Cambia las preferencias. Las estimaciones se guardan ordenadas y sin
 * repetir; cada una entre 1 minuto y 24 horas, y como mucho ocho.
 */
export class UpdatePreferences {
	constructor(private readonly preferences: UserPreferencesPort) {}

	async execute(change: PreferencesChange): AsyncResult<UserPreferences, ValidationError | StorageError> {
		const current = await this.preferences.load();
		if (current.isErr()) return err(current.error);
		const next = validate({ ...current.value, ...change });
		if (next.isErr()) return err(next.error);
		const saved = await this.preferences.save(next.value);
		return saved.isErr() ? err(saved.error) : ok(next.value);
	}
}

function validate(p: UserPreferences): Result<UserPreferences, ValidationError> {
	const presets = [...new Set(p.estimatePresetsMinutes)].sort((a, b) => a - b);
	if (presets.length === 0) return err(new ValidationError('estimatePresetsMinutes', 'needs at least one value'));
	if (presets.length > MAX_PRESETS) return err(new ValidationError('estimatePresetsMinutes', `cannot have more than ${MAX_PRESETS} values`));
	if (presets.some((m) => !Number.isInteger(m) || m < 1 || m > MAX_PRESET_MINUTES)) {
		return err(new ValidationError('estimatePresetsMinutes', 'each value must be between 1 minute and 24 hours'));
	}
	const idle = p.idleAfterMinutes;
	if (idle !== null && (!Number.isInteger(idle) || idle < 1 || idle > MAX_IDLE_MINUTES)) {
		return err(new ValidationError('idleAfterMinutes', `must be between 1 and ${MAX_IDLE_MINUTES} minutes`));
	}
	if (!DENSITIES.includes(p.density)) return err(new ValidationError('density', 'must be compact or comfortable'));
	const views = Object.entries(p.viewDensities);
	if (views.some(([view, d]) => !DENSITY_VIEWS.includes(view as DensityView) || !DENSITIES.includes(d))) {
		return err(new ValidationError('viewDensities', 'unknown view or density'));
	}
	return ok({
		estimatePresetsMinutes: presets,
		stopTimerOnClose: p.stopTimerOnClose,
		idleAfterMinutes: idle,
		showExcludedColumns: p.showExcludedColumns,
		density: p.density,
		densityPerView: p.densityPerView,
		viewDensities: Object.fromEntries(views)
	});
}
