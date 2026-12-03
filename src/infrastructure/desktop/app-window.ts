import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

/**
 * Ejecuta `handler` cuando el usuario cierra la ventana, antes de cerrarla.
 * Si `handler` devuelve `'keep'`, la ventana no se cierra (con icono en la
 * bandeja, Rust la esconde). Si falla, se cierra igual: cerrar nunca se
 * bloquea. Fuera de Tauri (`pnpm dev` en el navegador) no hace nada.
 * Devuelve cómo dejar de escuchar.
 */
export async function onWindowClose(handler: () => Promise<'close' | 'keep'>): Promise<() => void> {
	if (!isTauri()) return () => undefined;
	return getCurrentWindow().onCloseRequested(async (event) => {
		try {
			if ((await handler()) === 'keep') event.preventDefault();
		} catch {
			// Cerrar tiene prioridad sobre lo que no se haya podido hacer antes.
		}
	});
}
