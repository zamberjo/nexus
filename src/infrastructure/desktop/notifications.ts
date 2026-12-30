import { invoke, isTauri } from '@tauri-apps/api/core';

export async function notifyDesktop(title: string, body: string, onclick: 'inbox' | 'open' | `detail:${string}` = 'inbox'): Promise<void> {
	if (!isTauri()) return;
	// A desktop without notifications still has the sidebar counter.
	await invoke('notify', { title, body, onclick }).catch((error: unknown) => console.warn('desktop notification failed', error));
}
