import { t } from './i18n';

/** Short notice at the bottom right, with an optional action (Deshacer, Reintentar). */
export interface Toast {
	readonly id: number;
	readonly kind: 'info' | 'error';
	readonly message: string;
	readonly action: { readonly label: string; readonly run: () => Promise<unknown> } | null;
}

export const toasts = $state({ list: [] as Toast[] });

let nextId = 1;
/** Undo of the last reversible action, for Ctrl+Z. */
let lastUndo: { toastId: number; run: () => Promise<unknown> } | null = null;

/** Shows a notice: 6 s, or 8 s if it has an action (the design's motion spec). */
export function showToast(toast: Omit<Toast, 'id'>): number {
	const id = nextId++;
	toasts.list = [...toasts.list.slice(-3), { ...toast, id }];
	setTimeout(() => dismissToast(id), toast.action === null ? 6000 : 8000);
	return id;
}

export function dismissToast(id: number): void {
	toasts.list = toasts.list.filter((t) => t.id !== id);
	if (lastUndo?.toastId === id) lastUndo = null;
}

/** Notice for a done action with its "Deshacer"; Ctrl+Z does the same. */
export function showUndo(message: string, undo: () => Promise<unknown>): void {
	const toastId = showToast({ kind: 'info', message, action: { label: t('shell.toasts.undo'), run: undo } });
	lastUndo = { toastId, run: undo };
}

/** Undoes the last reversible action, if its notice is still visible. */
export async function undoLast(): Promise<boolean> {
	if (lastUndo === null) return false;
	const { toastId, run } = lastUndo;
	dismissToast(toastId);
	await run();
	return true;
}

/** Runs a notice's action and closes it. */
export async function runToastAction(toast: Toast): Promise<void> {
	dismissToast(toast.id);
	await toast.action?.run();
}
