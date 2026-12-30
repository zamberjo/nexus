import type { InstallOutcome, InstallProgress } from '#core/application/ports/app-updates';
import type { AvailableUpdate } from '#core/application/updates/check-for-update';
import type { AppError } from '#core/shared/errors';
import { nexus } from './nexus';
import { errorMessage } from './error-message';
import { showToast } from './toasts.svelte';

export const UPDATE_CHECK_MS = 6 * 60 * 60_000;

export const updates = $state<{
	available: AvailableUpdate | null;
	open: boolean;
	install: { state: 'idle' } | { state: 'running'; progress: InstallProgress } | { state: InstallOutcome } | { state: 'error'; message: string };
}>({ available: null, open: false, install: { state: 'idle' } });

/** Returns the failure: only whoever asked for the check shows it. */
export async function checkForUpdate(): Promise<AppError | null> {
	const app = await nexus();
	if (app.isErr()) return app.error;
	const found = await app.value.updates.check.execute();
	if (found.isErr()) {
		console.warn('update check failed', found.error.message);
		return found.error;
	}
	if (found.value?.version !== updates.available?.version) updates.install = { state: 'idle' };
	updates.available = found.value;
	return null;
}

export async function startUpdate(): Promise<void> {
	const update = updates.available;
	if (update === null || updates.install.state === 'running') return;
	if (update.installer === null) return openReleasePage();
	const app = await nexus();
	if (app.isErr()) return;
	updates.install = { state: 'running', progress: { phase: 'downloading', percent: null } };
	const installed = await app.value.updates.install.execute(update.installer, (progress) => {
		if (updates.install.state === 'running') updates.install.progress = progress;
	});
	if (installed.isOk()) updates.install = { state: installed.value };
	else if (installed.error.kind === 'UpdateInstallError' && installed.error.reason === 'cancelled') updates.install = { state: 'idle' };
	else updates.install = { state: 'error', message: errorMessage(installed.error) };
}

export async function openReleasePage(): Promise<void> {
	const app = await nexus();
	if (app.isErr() || updates.available === null) return;
	const opened = await app.value.links.open.execute(updates.available.url);
	if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
}
