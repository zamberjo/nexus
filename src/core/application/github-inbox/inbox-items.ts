import type { FollowLevel, GitHubNotificationThread, GitHubRelease, GitHubSearchItem } from '../ports/github-inbox';

/**
 * Los cuatro grupos del Inbox, en su orden: lo que te piden, tus PRs que
 * necesitan que muevas ficha, tus borradores y PRs que esperan a otros, y lo
 * que sigues.
 */
export type InboxGroup = 'asks' | 'my_prs' | 'waiting' | 'following';
export const INBOX_GROUPS: readonly InboxGroup[] = ['asks', 'my_prs', 'waiting', 'following'];

/** Por qué está un elemento en el Inbox. */
export type InboxReason =
	| { readonly kind: 'review_requested'; readonly team: string | null }
	| { readonly kind: 'mentioned' }
	| { readonly kind: 'assigned' }
	| { readonly kind: 'changes_requested' }
	| { readonly kind: 'checks_failed'; readonly check: string | null }
	| { readonly kind: 'conflict'; readonly base: string }
	| { readonly kind: 'approved' }
	| { readonly kind: 'unanswered'; readonly count: number }
	| { readonly kind: 'draft' }
	| { readonly kind: 'waiting_review'; readonly sinceEpochMs: number }
	| { readonly kind: 'thread' }
	| { readonly kind: 'repo_release' }
	| { readonly kind: 'repo_pr_opened' }
	| { readonly kind: 'repo_pr_merged' }
	| { readonly kind: 'repo_issue_opened' }
	| { readonly kind: 'search' };

/** Cómo va la review de una PR, como lo enseña la fila. */
export type InboxReviewState = 'pending' | 'changes_requested' | 'approved' | 'conflict';

export interface InboxItem {
	/** `owner/repo#n`, o `owner/repo@tag` en una release. */
	readonly key: string;
	readonly nodeId: string | null;
	readonly kind: 'issue' | 'pull_request' | 'release';
	readonly repository: string;
	readonly number: number | null;
	readonly title: string;
	readonly url: string;
	readonly group: InboxGroup;
	readonly reason: InboxReason;
	/** Quién lo provocó («@asantos»); `null` si no se sabe. */
	readonly actor: string | null;
	/** Cuándo pasó lo que lo trae aquí. */
	readonly atEpochMs: number;
	/**
	 * Versión del elemento (su `updatedAt` en GitHub). «Hecho» y «leído» se
	 * guardan contra ella: si sube, vuelve a aparecer sin leer.
	 */
	readonly version: number;
	/** Hilo de las notificaciones de GitHub, si lo hay: hecho y silenciar se reflejan en él. */
	readonly threadId: string | null;
	readonly labels: readonly { readonly name: string; readonly color: string }[];
	readonly assignees: readonly string[];
	readonly author: string | null;
	/** Solo PRs. */
	readonly pullRequest: {
		readonly draft: boolean;
		readonly state: 'open' | 'closed' | 'merged';
		readonly checks: { readonly state: 'success' | 'failure' | 'pending'; readonly passed: number; readonly total: number } | null;
		readonly review: InboxReviewState | null;
		/** Issues que cierra (`owner/repo#n`): la tarea en la que trabajar. */
		readonly linkedIssues: readonly { readonly key: string; readonly title: string; readonly url: string }[];
	} | null;
}

/** Actividad de un repo seguido en la ventana que se mira. */
export interface FollowedActivity {
	readonly repository: string;
	readonly level: FollowLevel;
	readonly prsOpened: readonly GitHubSearchItem[];
	readonly prsMerged: readonly GitHubSearchItem[];
	readonly issuesOpened: readonly GitHubSearchItem[];
	readonly releases: readonly GitHubRelease[];
}

/** Lo que se ha descargado de GitHub para montar el Inbox. */
export interface InboxSources {
	readonly viewer: string;
	readonly reviewRequested: readonly GitHubSearchItem[];
	readonly mentions: readonly GitHubSearchItem[];
	readonly assigned: readonly GitHubSearchItem[];
	readonly mine: readonly GitHubSearchItem[];
	/** `null` si el token no puede leer las notificaciones. */
	readonly notifications: readonly GitHubNotificationThread[] | null;
	readonly follows: readonly FollowedActivity[];
}

const sameLogin = (a: string | null, b: string) => a !== null && a.toLowerCase() === b.toLowerCase();

export function keyOf(repository: string, number: number): string {
	return `${repository}#${number}`;
}

function reviewOf(item: GitHubSearchItem): InboxReviewState | null {
	const pr = item.pullRequest;
	if (pr === null || pr.isDraft) return null;
	if (pr.mergeable === 'conflicting') return 'conflict';
	if (pr.reviewDecision === 'changes_requested') return 'changes_requested';
	if (pr.reviewDecision === 'approved') return 'approved';
	return 'pending';
}

function base(item: GitHubSearchItem, group: InboxGroup, reason: InboxReason, actor: string | null, atEpochMs: number): InboxItem {
	return {
		key: keyOf(item.repository, item.number),
		nodeId: item.nodeId,
		kind: item.kind,
		repository: item.repository,
		number: item.number,
		title: item.title,
		url: item.url,
		group,
		reason,
		actor,
		atEpochMs,
		version: item.updatedAtEpochMs,
		threadId: null,
		labels: item.labels,
		assignees: item.assignees,
		author: item.author,
		pullRequest:
			item.pullRequest === null
				? null
				: {
						draft: item.pullRequest.isDraft,
						state: item.state,
						checks: item.pullRequest.checks === null ? null : { state: item.pullRequest.checks.state, passed: item.pullRequest.checks.passed, total: item.pullRequest.checks.total },
						review: reviewOf(item),
						linkedIssues: item.pullRequest.linkedIssues.map((i) => ({ key: keyOf(i.repository, i.number), title: i.title, url: i.url }))
					}
	};
}

/** Lo último que hizo otra persona en el elemento: el último comentario si no es tuyo, o su autor. */
function lastActor(item: GitHubSearchItem, viewer: string): { actor: string | null; at: number } {
	const comment = item.lastComment;
	if (comment !== null && !sameLogin(comment.author, viewer)) return { actor: comment.author, at: comment.atEpochMs };
	return { actor: item.author, at: item.updatedAtEpochMs };
}

/** Tu PR abierta: ¿qué te toca hacer, o a quién está esperando? */
function classifyMine(item: GitHubSearchItem): InboxItem {
	const pr = item.pullRequest!;
	const at = item.updatedAtEpochMs;
	if (pr.isDraft) return base(item, 'waiting', { kind: 'draft' }, item.author, at);
	if (pr.reviewDecision === 'changes_requested') return base(item, 'my_prs', { kind: 'changes_requested' }, item.lastComment?.author ?? null, at);
	if (pr.checks?.state === 'failure') return base(item, 'my_prs', { kind: 'checks_failed', check: pr.checks.failing }, null, at);
	if (pr.mergeable === 'conflicting') return base(item, 'my_prs', { kind: 'conflict', base: pr.baseRef }, null, at);
	if (pr.unansweredThreads > 0) return base(item, 'my_prs', { kind: 'unanswered', count: pr.unansweredThreads }, item.lastComment?.author ?? null, at);
	if (pr.reviewDecision === 'approved' && pr.checks?.state !== 'pending' && pr.mergeable === 'mergeable') {
		return base(item, 'my_prs', { kind: 'approved' }, item.lastComment?.author ?? null, at);
	}
	return base(item, 'waiting', { kind: 'waiting_review', sinceEpochMs: item.createdAtEpochMs }, item.author, item.createdAtEpochMs);
}

function referenceUrl(thread: GitHubNotificationThread): string {
	const [repo, number] = (thread.subject.reference ?? '').split('#');
	return `https://github.com/${repo}/${thread.subject.type === 'PullRequest' ? 'pull' : 'issues'}/${number}`;
}

/**
 * Monta el Inbox con lo descargado: cada elemento una sola vez, en el primer
 * grupo que le toque (lo que te piden gana a lo demás), y ordenado por grupo
 * y de lo más reciente a lo más antiguo. Es puro: no mira el triaje.
 */
export function classifyInbox(sources: InboxSources): readonly InboxItem[] {
	const { viewer } = sources;
	const byKey = new Map<string, InboxItem>();
	const add = (item: InboxItem) => {
		if (!byKey.has(item.key)) byKey.set(item.key, item);
	};

	for (const item of sources.reviewRequested) {
		const requests = item.pullRequest?.reviewRequests ?? [];
		const toYou = requests.some((r) => 'login' in r && sameLogin(r.login, viewer));
		const team = toYou ? null : (requests.find((r): r is { team: string } => 'team' in r)?.team ?? null);
		add(base(item, 'asks', { kind: 'review_requested', team }, item.author, item.updatedAtEpochMs));
	}
	for (const item of sources.mentions) {
		const { actor, at } = lastActor(item, viewer);
		add(base(item, 'asks', { kind: 'mentioned' }, actor, at));
	}
	for (const item of sources.assigned) {
		add(base(item, 'asks', { kind: 'assigned' }, item.assignedBy, item.updatedAtEpochMs));
	}
	for (const item of sources.mine) {
		if (item.pullRequest !== null) add(classifyMine(item));
	}

	const threads = new Map<string, GitHubNotificationThread>();
	for (const thread of sources.notifications ?? []) {
		if (thread.subject.reference !== null) threads.set(thread.subject.reference.toLowerCase(), thread);
	}
	for (const thread of threads.values()) {
		const kind = thread.subject.type === 'PullRequest' ? 'pull_request' : thread.subject.type === 'Issue' ? 'issue' : null;
		if (kind === null || !thread.unread || byKey.has(thread.subject.reference!)) continue;
		const [repository, number] = thread.subject.reference!.split('#');
		add({
			key: thread.subject.reference!,
			nodeId: null,
			kind,
			repository: repository!,
			number: Number(number),
			title: thread.subject.title,
			url: referenceUrl(thread),
			group: 'following',
			reason: { kind: 'thread' },
			actor: null,
			atEpochMs: thread.updatedAtEpochMs,
			version: thread.updatedAtEpochMs,
			threadId: thread.threadId,
			labels: [],
			assignees: [],
			author: null,
			pullRequest: null
		});
	}

	for (const follow of sources.follows) {
		if (follow.level === 'silent') continue;
		for (const release of follow.releases) {
			add({
				key: `${release.repository}@${release.tagName}`,
				nodeId: null,
				kind: 'release',
				repository: release.repository,
				number: null,
				title: release.name === '' ? release.tagName : release.name,
				url: release.url,
				group: 'following',
				reason: { kind: 'repo_release' },
				actor: release.author,
				atEpochMs: release.publishedAtEpochMs,
				version: release.publishedAtEpochMs,
				threadId: null,
				labels: [],
				assignees: [],
				author: release.author,
				pullRequest: null
			});
		}
		if (follow.level === 'releases') continue;
		const others = (items: readonly GitHubSearchItem[]) => items.filter((i) => !sameLogin(i.author, viewer));
		for (const item of others(follow.prsMerged)) add(base(item, 'following', { kind: 'repo_pr_merged' }, item.author, item.updatedAtEpochMs));
		for (const item of others(follow.prsOpened)) add(base(item, 'following', { kind: 'repo_pr_opened' }, item.author, item.createdAtEpochMs));
		if (follow.level !== 'all') continue;
		for (const item of others(follow.issuesOpened)) add(base(item, 'following', { kind: 'repo_issue_opened' }, item.author, item.createdAtEpochMs));
	}

	// El hilo de GitHub se asocia a cualquier elemento con la misma referencia, para reflejar en él hecho y silenciar.
	const items = [...byKey.values()].map((item) => {
		const thread = threads.get(item.key.toLowerCase());
		return thread === undefined || item.threadId !== null ? item : { ...item, threadId: thread.threadId };
	});
	return items.sort((a, b) => INBOX_GROUPS.indexOf(a.group) - INBOX_GROUPS.indexOf(b.group) || b.atEpochMs - a.atEpochMs);
}

/** Resultado de una búsqueda guardada como elementos del Inbox (sin grupo propio). */
export function searchResultItems(items: readonly GitHubSearchItem[], viewer: string): readonly InboxItem[] {
	return items.map((item) => {
		const { actor, at } = lastActor(item, viewer);
		return base(item, 'following', { kind: 'search' }, actor, at);
	});
}
