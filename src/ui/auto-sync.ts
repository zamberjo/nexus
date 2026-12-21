/** How often the Projects sync while the app is open. */
export const AUTO_SYNC_INTERVAL_MS = 10 * 60_000;

/**
 * Runs `run` now and then every `intervalMs`, never overlapping: if the
 * previous run is still going (slow GitHub), that turn is skipped. An
 * exception in `run` is logged and does not stop later turns.
 * Returns the function that stops it.
 */
export function startAutoSync(run: () => Promise<void>, intervalMs: number = AUTO_SYNC_INTERVAL_MS): () => void {
	let running = false;
	const tick = async () => {
		if (running) return;
		running = true;
		try {
			await run();
		} catch (error) {
			// An unexpected exception must not stop the scheduler; the next turn retries.
			console.error('auto sync failed', error);
		} finally {
			running = false;
		}
	};
	void tick();
	const handle = setInterval(() => void tick(), intervalMs);
	return () => clearInterval(handle);
}
