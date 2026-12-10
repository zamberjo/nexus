import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { GitHubError } from './github';
import type { InboxItem } from '../github-inbox/inbox-items';

/** Issue o PR tal como la devuelve una búsqueda de GitHub, con lo que el Inbox necesita para clasificarla. */
export interface GitHubSearchItem {
	readonly nodeId: string;
	readonly kind: 'issue' | 'pull_request';
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly author: string | null;
	readonly createdAtEpochMs: number;
	readonly updatedAtEpochMs: number;
	readonly state: 'open' | 'closed' | 'merged';
	readonly labels: readonly { readonly name: string; readonly color: string }[];
	readonly assignees: readonly string[];
	/** Autor y fecha del último comentario, si lo hay. */
	readonly lastComment: { readonly author: string | null; readonly atEpochMs: number } | null;
	/** Quién asignó la issue por última vez (evento del timeline). */
	readonly assignedBy: string | null;
	/** Solo PRs (en issues, valores neutros). */
	readonly pullRequest: {
		readonly isDraft: boolean;
		readonly reviewDecision: 'review_required' | 'changes_requested' | 'approved' | null;
		readonly mergeable: 'mergeable' | 'conflicting' | 'unknown';
		readonly baseRef: string;
		/** Checks del último commit; `null` si no tiene. `failing`: nombre del primer check fallido. */
		readonly checks: { readonly state: 'success' | 'failure' | 'pending'; readonly passed: number; readonly total: number; readonly failing: string | null } | null;
		/** A quién se le ha pedido review: personas (login) y equipos (`org/slug`). */
		readonly reviewRequests: readonly ({ readonly login: string } | { readonly team: string })[];
		/** Hilos de review sin resolver cuyo último comentario no es del autor de la PR. */
		readonly unansweredThreads: number;
		/** Issues que la PR cierra al mergear («Closes owner/repo#n», o enlazadas en «Development»). */
		readonly linkedIssues: readonly { readonly repository: string; readonly number: number; readonly title: string; readonly url: string }[];
	} | null;
}

/** Hilo de las notificaciones de GitHub (REST). */
export interface GitHubNotificationThread {
	readonly threadId: string;
	readonly reason: string;
	readonly unread: boolean;
	readonly updatedAtEpochMs: number;
	readonly lastReadAtEpochMs: number | null;
	readonly subject: {
		readonly type: string;
		readonly title: string;
		/** `owner/repo#n` de la issue o PR; `null` en otros tipos (releases, discusiones…). */
		readonly reference: string | null;
	};
	readonly repository: string;
}

/** Release publicada en un repo seguido. */
export interface GitHubRelease {
	readonly repository: string;
	readonly tagName: string;
	readonly name: string;
	readonly url: string;
	readonly author: string | null;
	readonly publishedAtEpochMs: number;
}

/** Resultado de una búsqueda: el total que dice GitHub y la primera página. */
export interface GitHubSearchPage {
	readonly total: number;
	readonly items: readonly GitHubSearchItem[];
}

/** Lo que el Inbox pide a GitHub. */
export interface GitHubInboxPort {
	/** Búsqueda con la sintaxis de GitHub (`is:pr review-requested:@me`), de lo más reciente a lo más antiguo. */
	search(query: string, first: number): AsyncResult<GitHubSearchPage, GitHubError>;
	/**
	 * Notificaciones sin leer y recientes. `null` si el token no puede leerlas
	 * (uno de grano fino: GitHub responde 403).
	 */
	notifications(sinceEpochMs: number): AsyncResult<readonly GitHubNotificationThread[] | null, GitHubError>;
	/** Marca el hilo como hecho en GitHub (sale de su bandeja). */
	markThreadDone(threadId: string): AsyncResult<void, GitHubError>;
	/** Deja de seguir el hilo en GitHub. */
	muteThread(threadId: string): AsyncResult<void, GitHubError>;
	/** Releases publicadas en el repo desde esa fecha. */
	releases(repository: string, sinceEpochMs: number): AsyncResult<readonly GitHubRelease[], GitHubError>;
	/** Comenta en la issue o PR (por node id) y, si `close`, la cierra después. */
	comment(subjectNodeId: string, kind: 'issue' | 'pull_request', body: string, close: boolean): AsyncResult<void, GitHubError>;
}

/** Cuánto ruido se quiere de un repo seguido (acumulativo). */
export type FollowLevel = 'silent' | 'releases' | 'prs' | 'all';
export const FOLLOW_LEVELS: readonly FollowLevel[] = ['silent', 'releases', 'prs', 'all'];

export interface FollowedRepository {
	readonly repository: string;
	readonly level: FollowLevel;
}

/** Lo último que se descargó del Inbox: se enseña sin red y mientras se refresca. */
export interface InboxSnapshot {
	readonly fetchedAtEpochMs: number;
	readonly items: readonly InboxItem[];
	/** `false` si el token no puede leer las notificaciones de GitHub. */
	readonly notificationsAvailable: boolean;
}

export interface InboxSnapshotStore {
	load(): AsyncResult<InboxSnapshot | null, StorageError>;
	save(snapshot: InboxSnapshot): AsyncResult<void, StorageError>;
}

/** Estado de triaje de un elemento, solo en Nexus (y reflejado en GitHub cuando se puede). */
export interface InboxTriage {
	readonly key: string;
	/** Se marcó como hecho cuando el elemento iba por esta actualización; vuelve si hay otra más nueva. */
	readonly doneAtVersion: number | null;
	/** Cuándo se marcó como hecho (para «hoy has dejado N hechos»). */
	readonly doneAtEpochMs: number | null;
	readonly snoozedUntilEpochMs: number | null;
	readonly muted: boolean;
	/** Visto en Nexus hasta esta actualización; `null` = sin leer. */
	readonly readVersion: number | null;
	/** Acción que falta reflejar en GitHub (se reintenta al refrescar). */
	readonly remotePending: 'done' | 'mute' | null;
}

export interface InboxTriageRepository {
	all(): AsyncResult<readonly InboxTriage[], StorageError>;
	/** Crea o sustituye el estado de ese elemento. */
	save(triage: InboxTriage): AsyncResult<void, StorageError>;
}

export interface FollowedRepositoriesRepository {
	all(): AsyncResult<readonly FollowedRepository[], StorageError>;
	/** Sigue el repo con ese nivel (o lo cambia si ya lo seguía). */
	follow(repository: FollowedRepository): AsyncResult<void, StorageError>;
	unfollow(repository: string): AsyncResult<void, StorageError>;
}

export interface SavedSearch {
	readonly id: string;
	readonly name: string;
	readonly query: string;
}

export interface SavedSearchesRepository {
	all(): AsyncResult<readonly SavedSearch[], StorageError>;
	create(search: SavedSearch): AsyncResult<void, StorageError>;
	update(search: SavedSearch): AsyncResult<void, StorageError | NotFoundError>;
	remove(id: string): AsyncResult<void, StorageError>;
}
