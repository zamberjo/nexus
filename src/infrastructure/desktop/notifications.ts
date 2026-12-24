import { invoke, isTauri } from '@tauri-apps/api/core';

export async function notifyDesktop(title: string, body: string): Promise<void> {
	if (!isTauri()) return;
	// A desktop without notifications still has the sidebar counter.
	await invoke('notify', { title, body }).catch((error: unknown) => console.warn('desktop notification failed', error));
}
