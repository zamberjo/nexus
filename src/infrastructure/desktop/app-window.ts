import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

/**
 * Runs `handler` when the user closes the window, before it closes. If
 * `handler` returns `'keep'`, the window stays open (with a tray icon, Rust
 * hides it). If it throws, the window closes anyway: closing is never blocked.
 * Outside Tauri (`pnpm dev` in the browser) it does nothing. Returns the
 * unsubscribe function.
 */
export async function onWindowClose(handler: () => Promise<'close' | 'keep'>): Promise<() => void> {
	if (!isTauri()) return () => undefined;
	return getCurrentWindow().onCloseRequested(async (event) => {
		try {
			if ((await handler()) === 'keep') event.preventDefault();
		} catch (error) {
			// Closing wins over whatever could not be done first, but it should not go unnoticed.
			console.error('close handler failed', error);
		}
	});
}
