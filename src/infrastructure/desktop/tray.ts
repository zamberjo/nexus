import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/** Lo que la bandeja del sistema enseña (ver `src-tauri/src/tray.rs`). */
export interface TrayState {
	readonly running: { readonly taskId: string; readonly reference: string; readonly title: string; readonly startedAtEpochMs: number } | null;
	readonly canResume: boolean;
	readonly plan: readonly { readonly taskId: string; readonly reference: string; readonly title: string }[];
	readonly urgent: number;
	/** Menu texts, already translated: Rust only renders them. In `complete`, `{title}` stands for the running task's title. */
	readonly labels: TrayLabels;
}

export interface TrayLabels {
	readonly pause: string;
	readonly complete: string;
	readonly stopped: string;
	readonly resume: string;
	readonly plan: string;
	readonly open: string;
	readonly quit: string;
	readonly inbox: string;
}

/** Opción del menú elegida: pausar, reanudar, completar la tarea en marcha o arrancar una del plan. */
export interface TrayAction {
	readonly kind: 'pause' | 'resume' | 'complete' | 'start' | 'inbox' | 'detail';
	/** In `inbox`, the key of the item to open. */
	readonly taskId: string | null;
}

/** ¿Hay icono en la bandeja? Fuera de Tauri o sin bandeja en el escritorio, no. */
export async function trayAvailable(): Promise<boolean> {
	if (!isTauri()) return false;
	try {
		return await invoke<boolean>('tray_available');
	} catch {
		return false;
	}
}

export async function updateTray(state: TrayState): Promise<void> {
	// The tray only mirrors the window: if Rust cannot repaint it, the app keeps working.
	await invoke('tray_update', { state }).catch((error: unknown) => console.warn('tray_update failed', error));
}

export async function onTrayAction(handler: (action: TrayAction) => void): Promise<() => void> {
	return listen<TrayAction>('tray://action', (event) => handler(event.payload));
}

/** «Salir» en el menú: hacer lo de cerrar y llamar a `quitApp`. */
export async function onTrayQuit(handler: () => void): Promise<() => void> {
	return listen('tray://quit', () => handler());
}

export async function quitApp(): Promise<void> {
	await invoke('quit_app');
}
