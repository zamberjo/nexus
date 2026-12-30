import type { LanguagePreference } from '#core/application/ports/appearance-settings';
import { LANGUAGE_CACHE_KEY } from './i18n';
import { nexus } from './nexus';

const cached = () => localStorage.getItem(LANGUAGE_CACHE_KEY) ?? 'system';

/** Leaves the copy `t` reads at start-up like the saved preference; a reload changes the texts already on screen. */
function apply(preference: LanguagePreference): void {
	try {
		if (cached() === preference) return;
		localStorage.setItem(LANGUAGE_CACHE_KEY, preference);
		// Without a copy to read back, reloading would never end.
		if (cached() === preference) location.reload();
	} catch {
		// Without local storage the interface stays in the system language.
	}
}

export async function languagePreference(): Promise<LanguagePreference> {
	const app = await nexus();
	if (app.isErr()) return 'system';
	return (await app.value.appearance.language.execute()).unwrapOr('system');
}

export async function initLanguage(): Promise<void> {
	apply(await languagePreference());
}

export async function setLanguage(preference: LanguagePreference): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const saved = await app.value.appearance.setLanguage.execute(preference);
	if (saved.isOk()) apply(preference);
}
