import { invoke, isTauri } from '@tauri-apps/api/core';

export interface AboutInfo {
	readonly version: string;
	readonly package: string | null;
	readonly commit: string | null;
	readonly system: string;
	readonly webview: string | null;
	readonly tauri: string;
	readonly sqlite: string;
	readonly dataFolder: string;
}

export async function aboutInfo(): Promise<AboutInfo | null> {
	if (!isTauri()) return null;
	return invoke<AboutInfo>('about').catch((error: unknown) => {
		console.warn('about failed', error);
		return null;
	});
}
