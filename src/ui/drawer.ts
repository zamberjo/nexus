import { goto } from '$app/navigation';
import { page } from '$app/state';

/**
 * El drawer de detalle es `?task=<id>` sobre la ruta actual: abrir una tarea
 * no navega, la vista de fondo sigue ahí, y recargar o volver atrás conservan
 * el estado.
 */
export function taskHref(taskId: string): string {
	const url = new URL(page.url.href);
	url.searchParams.set('task', taskId);
	return `${pathOf(url)}${url.search}`;
}

/** Abre (o cambia) el drawer sin mover el scroll ni el foco de la vista de fondo. */
export function openTask(taskId: string): Promise<void> {
	return goto(taskHref(taskId), { reset: false });
}

export function closeTask(): Promise<void> {
	const url = new URL(page.url.href);
	url.searchParams.delete('task');
	return goto(`${pathOf(url)}${url.search}`, { reset: false });
}

/** En Tauri la URL es `tauri://localhost?…`: con un esquema no estándar la raíz llega como `''`, no `/`. */
function pathOf(url: URL): string {
	return url.pathname === '' ? '/' : url.pathname;
}

/** Tareas visibles en la vista de fondo, en orden, para pasar de una a otra con j/k. */
export function visibleTaskIds(): string[] {
	const ids = [...document.querySelectorAll<HTMLElement>('[data-testid="content"] [data-task-id]')].map((el) => el.dataset['taskId'] ?? '');
	return [...new Set(ids.filter((id) => id !== ''))];
}
