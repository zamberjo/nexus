/** Cada cuánto se sincronizan los Projects mientras la app está abierta. */
export const AUTO_SYNC_INTERVAL_MS = 10 * 60_000;

/**
 * Lanza `run` ahora y después cada `intervalMs`, sin solapar ejecuciones:
 * si la anterior sigue en marcha (GitHub lento), ese turno se salta. Una
 * excepción en `run` se registra y no detiene los turnos siguientes.
 * Devuelve la función que la detiene.
 */
export function startAutoSync(run: () => Promise<void>, intervalMs: number = AUTO_SYNC_INTERVAL_MS): () => void {
	let running = false;
	const tick = async () => {
		if (running) return;
		running = true;
		try {
			await run();
		} catch (error) {
			// Una excepción inesperada no debe parar el planificador; el siguiente turno lo reintenta.
			console.error('auto sync failed', error);
		} finally {
			running = false;
		}
	};
	void tick();
	const handle = setInterval(() => void tick(), intervalMs);
	return () => clearInterval(handle);
}
