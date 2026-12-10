import { errorMessage } from './error-message';
import { nexus } from './nexus';
import { notifyDataChanged } from './data-version.svelte';
import { showToast } from './toasts.svelte';

/**
 * Estado de la sincronización con GitHub compartido por todas las pantallas.
 * `revision` sube tras cada sincronización para que quien muestre tareas
 * las vuelva a leer.
 */
export const syncStatus = $state({
	running: false,
	lastRunAt: null as number | null,
	/** Mensaje si algún Project falló en la última sincronización. */
	problem: null as string | null,
	revision: 0
});

let inFlight: Promise<void> | null = null;
let again = false;
let lock: Promise<unknown> = Promise.resolve();

/**
 * Ejecuta `fn` sin intercalarse con una sincronización (ni con otra llamada a
 * esto): espera a que acabe la que esté en marcha. Para cambios de
 * configuración que la descarga lee, como el filtro de importación: si no,
 * una descarga ya empezada con el filtro viejo restauraría lo que se acaba de quitar.
 */
export function withSyncLock<T>(fn: () => Promise<T>): Promise<T> {
	const run = lock.then(fn, fn);
	lock = run.catch(() => undefined);
	return run;
}

/**
 * Sincroniza todos los Projects y deja el resultado en `syncStatus`. Nunca
 * corren dos a la vez: la reconciliación en tres vías necesita que descarga
 * y subida no se intercalen. Si se pide otra mientras hay una en marcha (un
 * cambio local justo después de otro), se hace una más al terminar.
 */
export function syncAllProjects(): Promise<void> {
	if (inFlight !== null) {
		again = true;
		return inFlight;
	}
	inFlight = (async () => {
		do {
			again = false;
			await withSyncLock(syncOnce);
		} while (again);
	})().finally(() => {
		inFlight = null;
	});
	return inFlight;
}

async function syncOnce(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	syncStatus.running = true;
	const result = await app.value.github.projects.syncAll.execute();
	syncStatus.running = false;
	if (result.isErr()) {
		syncStatus.problem = errorMessage(result.error);
	} else if (result.value.status === 'done') {
		const failed = result.value.projects.filter((p) => p.status === 'failed');
		syncStatus.lastRunAt = Date.now();
		const problem = failed.length === 0 ? null : failed.map((p) => (p.status === 'failed' ? errorMessage(p.error) : '')).join(' · ');
		// Un problema nuevo se avisa una vez, con "Reintentar"; si se repite en el siguiente turno, no.
		if (problem !== null && problem !== syncStatus.problem) {
			showToast({ kind: 'error', message: problem, action: { label: 'Reintentar', run: syncAllProjects } });
		}
		syncStatus.problem = problem;
	}
	syncStatus.revision++;
	notifyDataChanged();
}
