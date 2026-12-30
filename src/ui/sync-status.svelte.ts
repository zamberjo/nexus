import { announceDescriptionChanges } from './description-changes.svelte';
import { errorMessage } from './error-message';
import { nexus } from './nexus';
import { notifyDataChanged } from './data-version.svelte';
import { showToast } from './toasts.svelte';
import { t } from './i18n';

/**
 * GitHub sync state shared by every screen. `revision` goes up after each
 * sync so whoever shows tasks rereads them.
 */
export const syncStatus = $state({
	running: false,
	lastRunAt: null as number | null,
	/** Message if any Project failed in the last sync. */
	problem: null as string | null,
	revision: 0
});

let inFlight: Promise<void> | null = null;
let again = false;
let lock: Promise<unknown> = Promise.resolve();

/**
 * Runs `fn` without interleaving with a sync (or another call to this): it
 * waits for the running one to finish. For configuration changes the download
 * reads, such as the import filter: otherwise a download already started with
 * the old filter would restore what was just removed.
 */
export function withSyncLock<T>(fn: () => Promise<T>): Promise<T> {
	const run = lock.then(fn, fn);
	lock = run.catch(() => undefined);
	return run;
}

/**
 * Syncs every Project and leaves the result in `syncStatus`. Two never run at
 * once: the three-way reconciliation needs download and upload not to
 * interleave. If another is requested while one is running (a local change
 * right after another), one more runs when it finishes.
 */
export function syncAllProjects(): Promise<void> {
	if (inFlight !== null) {
		again = true;
		return inFlight;
	}
	inFlight = (async () => {
		do {
			again = false;
			await withSyncLock(syncOnce);
		} while (again);
	})().finally(() => {
		inFlight = null;
	});
	return inFlight;
}

async function syncOnce(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	syncStatus.running = true;
	const result = await app.value.github.projects.syncAll.execute();
	syncStatus.running = false;
	if (result.isErr()) {
		syncStatus.problem = errorMessage(result.error);
	} else if (result.value.status === 'done') {
		const failed = result.value.projects.filter((p) => p.status === 'failed');
		syncStatus.lastRunAt = Date.now();
		const problem = failed.length === 0 ? null : failed.map((p) => (p.status === 'failed' ? errorMessage(p.error) : '')).join(' · ');
		// A new problem is reported once, with "Reintentar"; if it repeats on the next turn, it isn't.
		if (problem !== null && problem !== syncStatus.problem) {
			showToast({ kind: 'error', message: problem, action: { label: t('common.retry'), run: syncAllProjects } });
		}
		syncStatus.problem = problem;
		void announceDescriptionChanges(result.value.projects.flatMap((p) => (p.status === 'synced' ? p.summary.pull.descriptionChanges : [])));
	}
	syncStatus.revision++;
	notifyDataChanged();
}
