import type { AsyncResult } from '../../shared/result';
import type { PullRequestState } from '../../domain/task/linked-pull-request';
import type {
	GitHubApiError,
	GitHubAuthError,
	GitHubNotConnectedError,
	GitHubRateLimitError,
	NetworkError,
	StorageError
} from '../../shared/errors';

/** Cualquier fallo al hablar con GitHub. `StorageError`: no se pudo leer el token del llavero. */
export type GitHubError =
	| NetworkError
	| GitHubRateLimitError
	| GitHubAuthError
	| GitHubNotConnectedError
	| GitHubApiError
	| StorageError;

/** Usuario dueño del token. */
export interface GitHubViewer {
	readonly login: string;
	readonly name: string | null;
}

/** Un Project v2 visible con el token: los del usuario y los de sus organizaciones. */
export interface GitHubProjectSummary {
	readonly nodeId: string;
	readonly number: number;
	readonly title: string;
	readonly ownerLogin: string;
	readonly ownerType: 'organization' | 'user';
	readonly closed: boolean;
}

/**
 * Projects que se han podido leer y dueños (usuario u organización) cuyos
 * Projects el token no puede ver, p. ej. un PAT de grano fino sin permiso
 * de Projects en esa organización.
 */
export interface GitHubProjectListing {
	readonly projects: readonly GitHubProjectSummary[];
	readonly inaccessibleOwners: readonly string[];
}

export interface GitHubSelectOption {
	readonly id: string;
	readonly name: string;
}

/** Custom Fields del Project que Nexus sabe usar. Los de otros tipos (texto, fecha, iteración) no aparecen. */
export interface GitHubProjectFields {
	readonly project: GitHubProjectSummary;
	readonly singleSelectFields: readonly { readonly id: string; readonly name: string; readonly options: readonly GitHubSelectOption[] }[];
	readonly numberFields: readonly { readonly id: string; readonly name: string }[];
}

/** PR que cerrará la issue al hacer merge (`closedByPullRequestsReferences`). */
export interface GitHubPullRequest {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	readonly updatedAtEpochMs: number;
	readonly branch: string | null;
	/** Checks/CI del último commit; `null` si no tiene. */
	readonly checks: { readonly state: 'pending' | 'success' | 'failure'; readonly passed: number; readonly total: number } | null;
}

/** Issue de un item de Project, con lo que Nexus copia en la tarea. */
export interface GitHubProjectIssue {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly closed: boolean;
	readonly assignees: readonly string[];
	readonly labels: readonly { readonly name: string; readonly color: string }[];
	readonly commentCount: number;
	readonly pullRequests: readonly GitHubPullRequest[];
}

/**
 * Item de un Project v2 cuyo contenido es una issue. Los borradores, las PRs
 * y los items de repositorios que el token no ve no aparecen.
 */
export interface GitHubProjectItem {
	readonly itemId: string;
	readonly issue: GitHubProjectIssue;
	/** Valor de cada campo single-select, por id de campo. */
	readonly singleSelectValues: Readonly<Record<string, string>>;
	/** Valor de cada campo numérico, por id de campo. */
	readonly numberValues: Readonly<Record<string, number>>;
	/** Todos los campos con valor (menos el título), ya como texto: «Sprint 12», «Backend», «3.5». */
	readonly fieldValues: readonly { readonly fieldId: string; readonly name: string; readonly value: string }[];
	/**
	 * `false`: solo lo de la lista ligera (issue, estado, asignados, campos);
	 * labels, comentarios y PRs vienen vacíos y no hay que tomarlos por buenos.
	 */
	readonly detailed: boolean;
}

/** Un comentario (o la descripción) de una issue, ya convertido a HTML por GitHub. */
export interface GitHubComment {
	readonly author: string | null;
	readonly createdAtEpochMs: number;
	/** HTML que genera GitHub a partir del markdown. Sin sanear: lo sanea quien lo pinta. */
	readonly bodyHtml: string;
	/** El markdown tal cual se escribió (para copiarlo). */
	readonly markdown: string;
	readonly url: string;
	/**
	 * `comment`: comentario normal. `review`: una review de una PR, con lo que
	 * decidió. `review_comment`: comentario de una review sobre una línea de
	 * código, con su fichero.
	 */
	readonly kind: 'comment' | 'review' | 'review_comment';
	readonly reviewState: 'approved' | 'changes_requested' | 'commented' | 'dismissed' | null;
	readonly path: string | null;
}

/** Descripción y comentarios de una issue o PR. */
export interface GitHubIssueConversation {
	readonly description: GitHubComment;
	/** Los más recientes, del más antiguo al más nuevo. En una PR incluye sus reviews y los comentarios de código. */
	readonly comments: readonly GitHubComment[];
	readonly totalComments: number;
}

/** PR reciente del usuario (de cualquier repositorio), para vincularla a una issue. */
export interface RecentPullRequest {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	readonly updatedAtEpochMs: number;
}

/** Puerto hacia GitHub. Crecerá con issues, PRs y escritura de campos. */
export interface GitHubPort {
	viewer(): AsyncResult<GitHubViewer, GitHubError>;
	listProjects(): AsyncResult<GitHubProjectListing, GitHubError>;
	/** Project por dueño y número; `null` si no existe (o GitHub lo oculta como si no existiera). */
	findProject(ownerType: 'organization' | 'user', ownerLogin: string, number: number): AsyncResult<GitHubProjectSummary | null, GitHubError>;
	/**
	 * Todos los items-issue del Project (pagina por dentro). Solo los que
	 * cumplen `wanted` (mirando la lista ligera) vienen con detalle. `null` si
	 * el Project no existe.
	 */
	projectItems(projectNodeId: string, wanted?: (item: GitHubProjectItem) => boolean): AsyncResult<readonly GitHubProjectItem[] | null, GitHubError>;
	/** Escribe un Custom Field numérico de un item (p. ej. el tiempo imputado). */
	setItemNumberField(projectNodeId: string, itemId: string, fieldId: string, value: number): AsyncResult<void, GitHubError>;
	/** Elige una opción de un Custom Field single-select de un item (p. ej. mover de columna). */
	setItemSingleSelectField(projectNodeId: string, itemId: string, fieldId: string, optionId: string): AsyncResult<void, GitHubError>;
	/** Asigna la issue a esas personas (logins), además de las que ya tenga. */
	addAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError>;
	/** Quita esas personas de la issue. */
	removeAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError>;
	/** Vacía un Custom Field de un item (p. ej. quitar la estimación). */
	clearItemField(projectNodeId: string, itemId: string, fieldId: string): AsyncResult<void, GitHubError>;
	/** Tus PRs más recientes (autor tú), de cualquier repositorio, de la más reciente a la más antigua. */
	recentPullRequests(): AsyncResult<readonly RecentPullRequest[], GitHubError>;
	/**
	 * Vincula la PR a la issue `owner/repo#n` como hace GitHub: añadiendo
	 * «Closes owner/repo#n» a su descripción (si no lo dice ya). Así aparece en
	 * «Development» de la issue y la cierra al mergear.
	 */
	linkPullRequestToIssue(pullRequestNodeId: string, issueReference: string): AsyncResult<void, GitHubError>;
	/** Descripción y últimos comentarios de una issue; `null` si no existe o el token no la ve. */
	issueConversation(issueNodeId: string): AsyncResult<GitHubIssueConversation | null, GitHubError>;
	/** `null` si el Project no existe o el token no puede verlo. */
	projectFields(projectNodeId: string): AsyncResult<GitHubProjectFields | null, GitHubError>;
}
