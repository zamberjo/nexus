import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

export const INBOX_LAYOUTS = ['list', 'table', 'roadmap'] as const;
export type InboxLayout = (typeof INBOX_LAYOUTS)[number];

/**
 * Saved task inbox view: name, view and the query (filters, search and grouping)
 * as the UI serializes it. The core stores the query without interpreting it.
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
