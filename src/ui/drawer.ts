import { goto } from '$app/navigation';
import { page } from '$app/state';

/**
 * The detail drawer is `?task=<id>` on top of the current route: opening a
 * task does not navigate, the background view stays, and reloading or going
 * back keeps the state.
 */
export function taskHref(taskId: string): string {
	const url = new URL(page.url.href);
	url.searchParams.set('task', taskId);
	return `${pathOf(url)}${url.search}`;
}

/** Opens (or switches) the drawer without moving the background view's scroll or focus. */
export function openTask(taskId: string): Promise<void> {
	return goto(taskHref(taskId), { reset: false });
}

export function closeTask(): Promise<void> {
	const url = new URL(page.url.href);
	url.searchParams.delete('task');
	return goto(`${pathOf(url)}${url.search}`, { reset: false });
}

/** In Tauri the URL is `tauri://localhost?…`: with a non-standard scheme the root arrives as `''`, not `/`. */
function pathOf(url: URL): string {
	return url.pathname === '' ? '/' : url.pathname;
}

/** Tasks visible in the background view, in order, to step through with j/k. */
export function visibleTaskIds(): string[] {
	const ids = [...document.querySelectorAll<HTMLElement>('[data-testid="content"] [data-task-id]')].map((el) => el.dataset['taskId'] ?? '');
	return [...new Set(ids.filter((id) => id !== ''))];
}
