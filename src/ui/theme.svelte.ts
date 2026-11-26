import type { ThemePreference } from '#core/application/ports/appearance-settings';
import { nexus } from './nexus';

/** Copia local del tema para pintarlo antes de que cargue la app (la lee app.html). */
const CACHE_KEY = 'nexus.theme';

/** Tema elegido y el que se está mostrando. */
export const theme = $state({ preference: 'system' as ThemePreference, resolved: 'light' as 'light' | 'dark' });

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

function apply(preference: ThemePreference): void {
	theme.preference = preference;
	theme.resolved = preference === 'system' ? (systemDark() ? 'dark' : 'light') : preference;
	document.documentElement.dataset['theme'] = theme.resolved;
	try {
		localStorage.setItem(CACHE_KEY, preference);
	} catch {
		// Sin almacenamiento local solo se pierde el pintado anticipado.
	}
}

/** Lee el tema guardado y sigue los cambios del sistema mientras sea `system`. */
export async function initTheme(): Promise<void> {
	if (typeof matchMedia === 'function') {
		matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
			if (theme.preference === 'system') apply('system');
		});
	}
	const app = await nexus();
	if (app.isErr()) return;
	const stored = await app.value.appearance.theme.execute();
	apply(stored.isOk() ? stored.value : 'system');
}

export async function setTheme(preference: ThemePreference): Promise<void> {
	apply(preference);
	const app = await nexus();
	if (app.isOk()) await app.value.appearance.setTheme.execute(preference);
}
