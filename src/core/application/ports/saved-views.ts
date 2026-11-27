import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

export const INBOX_LAYOUTS = ['list', 'table', 'roadmap'] as const;
export type InboxLayout = (typeof INBOX_LAYOUTS)[number];

/**
 * Vista guardada de la Bandeja: nombre, vista y la consulta (filtros,
 * búsqueda y agrupación) tal como la serializa la UI. El core no interpreta
 * la consulta: solo la guarda.
 */
export interface SavedView {
	readonly id: string;
	readonly name: string;
	readonly layout: InboxLayout;
	readonly query: string;
}

export interface SavedViewsPort {
	list(): AsyncResult<readonly SavedView[], StorageError>;
	saveAll(views: readonly SavedView[]): AsyncResult<void, StorageError>;
}
