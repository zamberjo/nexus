import { densityFor, type Density, type DensityView } from '#core/application/ports/user-preferences';
import type { AppError } from '#core/shared/errors';
import { preferences, updatePreferences } from './preferences.svelte';

/** Densidad con la que se pinta ahora una lista (reactiva: lee `preferences`). */
export function densityOf(view: DensityView): Density {
	return densityFor(preferences.value, view);
}

/**
 * Cambia la densidad desde una lista: si cada lista recuerda la suya, solo la
 * de esa; si no, la de todas.
 */
export function setDensity(view: DensityView, density: Density): Promise<AppError | null> {
	const p = preferences.value;
	return p.densityPerView ? updatePreferences({ viewDensities: { ...p.viewDensities, [view]: density } }) : updatePreferences({ density });
}

export function toggleDensity(view: DensityView): Promise<AppError | null> {
	return setDensity(view, densityOf(view) === 'compact' ? 'comfortable' : 'compact');
}
