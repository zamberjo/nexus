import { t } from './i18n';

/** Aviso breve abajo a la derecha, con una acción opcional (Deshacer, Reintentar). */
export interface Toast {
	readonly id: number;
	readonly kind: 'info' | 'error';
	readonly message: string;
	readonly action: { readonly label: string; readonly run: () => Promise<unknown> } | null;
}

export const toasts = $state({ list: [] as Toast[] });

let nextId = 1;
/** Deshacer de la última acción reversible, para Ctrl+Z. */
let lastUndo: { toastId: number; run: () => Promise<unknown> } | null = null;

/** Muestra un aviso: 6 s, u 8 s si lleva acción (especificación de movimiento del diseño). */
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

/** Aviso de una acción hecha con su "Deshacer"; Ctrl+Z hace lo mismo. */
export function showUndo(message: string, undo: () => Promise<unknown>): void {
	const toastId = showToast({ kind: 'info', message, action: { label: t('shell.toasts.undo'), run: undo } });
	lastUndo = { toastId, run: undo };
}

/** Deshace la última acción reversible, si su aviso sigue a la vista. */
export async function undoLast(): Promise<boolean> {
	if (lastUndo === null) return false;
	const { toastId, run } = lastUndo;
	dismissToast(toastId);
	await run();
	return true;
}

/** Ejecuta la acción de un aviso y lo cierra. */
export async function runToastAction(toast: Toast): Promise<void> {
	dismissToast(toast.id);
	await toast.action?.run();
}
