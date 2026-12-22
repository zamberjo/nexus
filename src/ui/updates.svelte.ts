import type { AvailableUpdate } from '#core/application/updates/check-for-update';
import { nexus } from './nexus';
import { errorMessage } from './error-message';
import { showToast } from './toasts.svelte';

/** How often the app looks for a new version while it is open. */
export const UPDATE_CHECK_MS = 6 * 60 * 60_000;

/** New version of the app: what is available, whether its dialog is open and how far the installation is. */
export const updates = $state<{
	available: AvailableUpdate | null;
	open: boolean;
	install: { state: 'idle' } | { state: 'downloading' } | { state: 'opened' } | { state: 'error'; message: string };
}>({ available: null, open: false, install: { state: 'idle' } });

export async function checkForUpdate(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const found = await app.value.updates.check.execute();
	if (found.isErr()) {
		// Nobody asked for this check: without network, the next one tells.
		console.warn('update check failed', found.error.message);
		return;
	}
	if (found.value?.version !== updates.available?.version) updates.install = { state: 'idle' };
	updates.available = found.value;
}

/** Downloads and opens the installer; where the app can't install, opens the release page. */
export async function startUpdate(): Promise<void> {
	const update = updates.available;
	if (update === null || updates.install.state === 'downloading') return;
	if (update.installer === null) return openReleasePage();
	const app = await nexus();
	if (app.isErr()) return;
	updates.install = { state: 'downloading' };
	const installed = await app.value.updates.install.execute(update.installer);
	updates.install = installed.isErr() ? { state: 'error', message: errorMessage(installed.error) } : { state: 'opened' };
}

export async function openReleasePage(): Promise<void> {
	const app = await nexus();
	if (app.isErr() || updates.available === null) return;
	const opened = await app.value.links.open.execute(updates.available.url);
	if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
}
