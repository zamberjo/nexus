import { invoke, isTauri } from '@tauri-apps/api/core';

export interface HookSession {
	readonly title: string;
	readonly reference: string;
	readonly minutes: number;
}

export interface HooksStatus {
	readonly folder: string;
	readonly start: boolean;
	readonly end: boolean;
}

/** Resolves to the error message, or `null` if it ran or there is no script. */
export async function runHook(hook: 'deepWorkStart' | 'deepWorkEnd', session: HookSession): Promise<string | null> {
	if (!isTauri()) return null;
	try {
		await invoke('run_hook', { hook, session });
		return null;
	} catch (error) {
		return String(error);
	}
}

export async function hooksStatus(): Promise<HooksStatus | null> {
	if (!isTauri()) return null;
	try {
		return await invoke<HooksStatus>('hooks_status');
	} catch (error) {
		console.warn('hooks_status failed', error);
		return null;
	}
}
