import type { GitHubInbox, TriageAction } from '#core/application/github-inbox/use-cases';
import type { AppError } from '#core/shared/errors';
import { nexus } from './nexus';
import { errorMessage } from './error-message';
import { showToast, showUndo } from './toasts.svelte';

/** Cada cuánto se refresca el Inbox mientras la app está abierta, y cuánto se espera para reintentar sin red. */
export const INBOX_REFRESH_MS = 5 * 60_000;
export const INBOX_RETRY_MS = 30_000;

/**
 * Inbox de GitHub compartido por la pantalla, la barra lateral y la bandeja
 * del sistema. `value` es lo último descargado (también sin red); `error`, el
 * último fallo al refrescar, y `retryAt`, cuándo se reintenta solo.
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

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;

/** Descarga el Inbox de GitHub. Sin red deja la copia y reintenta en 30 s. Nunca hay dos a la vez. */
export function refreshGitHubInbox(): Promise<void> {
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
		const refreshed = await app.value.inbox.refresh.execute();
		githubInbox.refreshing = false;
		if (refreshed.isOk()) {
			githubInbox.value = refreshed.value;
			githubInbox.error = null;
			githubInbox.retryAt = null;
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

const ACTION_TEXT: Record<'done' | 'mute' | 'snooze', (n: number) => string> = {
	done: (n) => (n === 1 ? 'Hecho' : `${n} hechos`),
	mute: (n) => (n === 1 ? 'Hilo silenciado' : `${n} hilos silenciados`),
	snooze: (n) => (n === 1 ? 'Pospuesto' : `${n} pospuestos`)
};

/**
 * Triaje desde la UI: lo aplica, relee el Inbox y, en hecho, silenciar y
 * posponer, avisa con «Deshacer» (también Ctrl+Z). Si no se pudo reflejar en
 * GitHub por falta de red, lo dice.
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
	if (action.kind === 'done' || action.kind === 'mute' || action.kind === 'snooze') {
		const queued = result.value.some((r) => r.queued);
		const message = `${ACTION_TEXT[action.kind](keys.length)}${queued ? ' · en cola, se enviará a GitHub al reconectar' : ''}`;
		showUndo(message, async () => {
			const back = await nexus();
			if (back.isErr()) return;
			for (const r of result.value) await back.value.inbox.triage.execute([r.previous.key], { kind: 'restore', previous: r.previous });
			await loadGitHubInbox();
		});
	}
	return null;
}
