import { DEFAULT_PREFERENCES, type UserPreferences } from '#core/application/ports/user-preferences';
import type { PreferencesChange } from '#core/application/settings/preferences';
import type { AppError } from '#core/shared/errors';
import { nexus } from './nexus';

/** Preferencias de uso, compartidas por todas las pantallas. Mientras cargan, las de por defecto. */
export const preferences = $state<{ value: UserPreferences }>({ value: DEFAULT_PREFERENCES });

export async function loadPreferences(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const loaded = await app.value.preferences.get.execute();
	if (loaded.isOk()) preferences.value = loaded.value;
}

export async function updatePreferences(change: PreferencesChange): Promise<AppError | null> {
	const app = await nexus();
	if (app.isErr()) return app.error;
	const saved = await app.value.preferences.update.execute(change);
	if (saved.isErr()) return saved.error;
	preferences.value = saved.value;
	return null;
}
