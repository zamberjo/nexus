import { invoke, isTauri } from '@tauri-apps/api/core';

/** What a click opens: just the window, the Inbox (or one of its items, by key) or a task's detail. */
export type NotificationTarget = 'open' | 'inbox' | `inbox:${string}` | `detail:${string}`;

export async function notifyDesktop(title: string, body: string, onclick: NotificationTarget): Promise<void> {
	if (!isTauri()) return;
	// A desktop without notifications still has the sidebar counter.
	await invoke('notify', { title, body, onclick }).catch((error: unknown) => console.warn('desktop notification failed', error));
}
