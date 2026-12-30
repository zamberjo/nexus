import type { GitHubInbox, TriageAction } from '#core/application/github-inbox/use-cases';
import type { AppError } from '#core/shared/errors';
import { newlyUrgent, type InboxEntry } from '#core/application/github-inbox/inbox-view';
import { notifyDesktop } from '#infrastructure/desktop/notifications';
import { nexus } from './nexus';
import { refOf, whyText } from './github-inbox-format';
import { deepWork } from './deep-work.svelte';
import { preferences } from './preferences.svelte';
import { errorMessage } from './error-message';
import { showToast, showUndo } from './toasts.svelte';
import { t } from './i18n';

/** How often the Inbox refreshes while the app is open, and how long to wait before retrying without network. */
export const INBOX_REFRESH_MS = 5 * 60_000;
export const INBOX_RETRY_MS = 30_000;

/**
 * GitHub Inbox shared by the screen, the sidebar and the system tray. `value`
 * is the last download (also offline); `error`, the last refresh failure; and
 * `retryAt`, when it retries on its own.
 */
export const githubInbox = $state<{
	value: GitHubInbox | null;
	refreshing: boolean;
	error: AppError | null;
	retryAt: number | null;
	connected: boolean;
}>({ value: null, refreshing: false, error: null, retryAt: null, connected: false });

export async function loadGitHubInbox(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const got = await app.value.inbox.get.execute();
	if (got.isOk()) githubInbox.value = got.value;
}

const MAX_LISTED = 3;

async function announce(entries: readonly InboxEntry[]): Promise<void> {
	const first = entries[0];
	if (first === undefined || !preferences.value.notifyUrgent) return;
	if (deepWork.phase.name === 'working') return;
	const reading = document.hasFocus() && location.pathname.startsWith('/github');
	if (reading) return;
	if (entries.length === 1) await notifyDesktop(whyText(first.item), `${refOf(first.item)} · ${first.item.title}`, `inbox:${first.item.key}`);
	else await notifyDesktop(t('githubInbox.notification.many', { count: entries.length }), entries.slice(0, MAX_LISTED).map((e) => `${refOf(e.item)} · ${e.item.title}`).join('\n'), 'inbox');
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;

/**
 * Downloads the GitHub Inbox. Offline it keeps the copy and retries in 30 s.
 * Never two at once. `quiet`: nothing it brings is announced.
 */
export function refreshGitHubInbox({ quiet = false } = {}): Promise<void> {
	if (quiet && running !== null) return running.then(() => refreshGitHubInbox({ quiet }));
	running ??= (async () => {
		const app = await nexus();
		if (app.isErr()) return;
		const connection = await app.value.github.connection.execute();
		githubInbox.connected = connection.isOk() && connection.value.status === 'connected';
		if (!githubInbox.connected) {
			githubInbox.error = null;
			await loadGitHubInbox();
			return;
		}
		githubInbox.refreshing = true;
		if (retryTimer !== null) clearTimeout(retryTimer);
		retryTimer = null;
		if (githubInbox.value === null) await loadGitHubInbox();
		const previous = githubInbox.value;
		const refreshed = await app.value.inbox.refresh.execute();
		githubInbox.refreshing = false;
		if (refreshed.isOk()) {
			githubInbox.value = refreshed.value;
			githubInbox.error = null;
			githubInbox.retryAt = null;
			if (!quiet && previous !== null && previous.fetchedAtEpochMs !== null) await announce(newlyUrgent(previous.view, refreshed.value.view));
			return;
		}
		githubInbox.error = refreshed.error;
		await loadGitHubInbox();
		if (refreshed.error.kind === 'NetworkError') {
			githubInbox.retryAt = Date.now() + INBOX_RETRY_MS;
			retryTimer = setTimeout(() => void refreshGitHubInbox(), INBOX_RETRY_MS);
		}
	})().finally(() => {
		running = null;
	});
	return running;
}

const ACTION_TEXT: Record<'done' | 'mute' | 'snooze' | 'read', (n: number) => string> = {
	done: (n) => t('githubInbox.toasts.done', n),
	mute: (n) => t('githubInbox.toasts.mute', n),
	snooze: (n) => t('githubInbox.toasts.snooze', n),
	read: (n) => t('githubInbox.toasts.read', n)
};

/**
 * Triage from the UI: applies it, rereads the Inbox and, for done, mute,
 * snooze and several marked read at once, shows «Deshacer» (also Ctrl+Z). Says so if it could not be
 * mirrored on GitHub for lack of network.
 */
export async function triage(keys: readonly string[], action: TriageAction): Promise<AppError | null> {
	if (keys.length === 0) return null;
	const app = await nexus();
	if (app.isErr()) return app.error;
	const result = await app.value.inbox.triage.execute(keys, action);
	await loadGitHubInbox();
	if (result.isErr()) {
		showToast({ kind: 'error', message: errorMessage(result.error), action: null });
		return result.error;
	}
	// Reading one is what opening it does: only a bulk one is worth undoing.
	if (action.kind === 'done' || action.kind === 'mute' || action.kind === 'snooze' || (action.kind === 'read' && keys.length > 1)) {
		const queued = result.value.some((r) => r.queued);
		const message = `${ACTION_TEXT[action.kind](keys.length)}${queued ? t('githubInbox.toasts.queuedSuffix') : ''}`;
		showUndo(message, async () => {
			const back = await nexus();
			if (back.isErr()) return;
			for (const r of result.value) await back.value.inbox.triage.execute([r.previous.key], { kind: 'restore', previous: r.previous });
			await loadGitHubInbox();
		});
	}
	return null;
}
