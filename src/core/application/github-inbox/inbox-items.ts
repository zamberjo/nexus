import type { FollowLevel, GitHubNotificationThread, GitHubRelease, GitHubSearchItem } from '../ports/github-inbox';

/**
 * The four Inbox groups, in order: what others ask of you, your PRs waiting
 * on you, your drafts and PRs waiting on others, and what you follow.
 */
export type InboxGroup = 'asks' | 'my_prs' | 'waiting' | 'following';
export const INBOX_GROUPS: readonly InboxGroup[] = ['asks', 'my_prs', 'waiting', 'following'];

/** Why an item is in the Inbox. */
export type InboxReason =
	| { readonly kind: 'review_requested'; readonly team: string | null }
	| { readonly kind: 'mentioned' }
	| { readonly kind: 'assigned' }
	| { readonly kind: 'commented' }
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

/** Review status of a PR, as the row shows it. */
export type InboxReviewState = 'pending' | 'changes_requested' | 'approved' | 'conflict';

export interface InboxItem {
	/** `owner/repo#n`, or `owner/repo@tag` for a release. */
	readonly key: string;
	readonly nodeId: string | null;
	readonly kind: 'issue' | 'pull_request' | 'release';
	readonly repository: string;
	readonly number: number | null;
	readonly title: string;
	readonly url: string;
	readonly group: InboxGroup;
	readonly reason: InboxReason;
	/** Who triggered it ("@asantos"); `null` if unknown. */
	readonly actor: string | null;
	/** When the event that brought it here happened. */
	readonly atEpochMs: number;
	/**
	 * Item version (its `updatedAt` on GitHub). "Done" and "read" are stored
	 * against it: if it moves forward, the item reappears unread.
	 */
	readonly version: number;
	readonly lastChangeByViewer: boolean;
	/** GitHub notification thread, if any: done and mute are mirrored to it. */
	readonly threadId: string | null;
	readonly labels: readonly { readonly name: string; readonly color: string }[];
	readonly assignees: readonly string[];
	readonly author: string | null;
	/** PRs only. */
	readonly pullRequest: {
		readonly draft: boolean;
		readonly state: 'open' | 'closed' | 'merged';
		readonly checks: { readonly state: 'success' | 'failure' | 'pending'; readonly passed: number; readonly total: number } | null;
		readonly review: InboxReviewState | null;
		/** Issues it closes (`owner/repo#n`): the task to work on. */
		readonly linkedIssues: readonly { readonly key: string; readonly title: string; readonly url: string }[];
	} | null;
}

/** Activity of a watched repo within the time window checked. */
export interface FollowedActivity {
	readonly repository: string;
	readonly level: FollowLevel;
	readonly prsOpened: readonly GitHubSearchItem[];
	readonly prsMerged: readonly GitHubSearchItem[];
	readonly issuesOpened: readonly GitHubSearchItem[];
	readonly releases: readonly GitHubRelease[];
}

/** What was downloaded from GitHub to build the Inbox. */
export interface InboxSources {
	readonly viewer: string;
	readonly reviewRequested: readonly GitHubSearchItem[];
	readonly mentions: readonly GitHubSearchItem[];
	readonly assigned: readonly GitHubSearchItem[];
	readonly mine: readonly GitHubSearchItem[];
	/** `null` if the token cannot read notifications. */
	readonly notifications: readonly GitHubNotificationThread[] | null;
	readonly follows: readonly FollowedActivity[];
}

/** GitHub can set an item's `updatedAt` a few seconds after the comment that caused it. */
const COMMENT_LAG_MS = 10_000;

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
		lastChangeByViewer: false,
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

const someoneElse = (login: string | null, viewer: string) => (sameLogin(login, viewer) ? null : login);

function lastReviewer(item: GitHubSearchItem, verdict: 'changes_requested' | 'approved'): string | null {
	return item.pullRequest?.verdicts.findLast((v) => v.state === verdict)?.reviewer ?? null;
}

/** Latest action by someone else on the item: the last comment if it isn't yours, otherwise its author. */
function lastActor(item: GitHubSearchItem, viewer: string): { actor: string | null; at: number } {
	const comment = item.lastComment;
	if (comment !== null && !sameLogin(comment.author, viewer)) return { actor: comment.author, at: comment.atEpochMs };
	return { actor: item.author, at: item.updatedAtEpochMs };
}

/** Your open PR: what you have to do, or whom it is waiting on. */
function classifyMine(item: GitHubSearchItem, viewer: string): InboxItem {
	const pr = item.pullRequest!;
	const at = item.updatedAtEpochMs;
	if (pr.isDraft) return base(item, 'waiting', { kind: 'draft' }, item.author, at);
	if (pr.reviewDecision === 'changes_requested') return base(item, 'my_prs', { kind: 'changes_requested' }, lastReviewer(item, 'changes_requested'), at);
	if (pr.checks?.state === 'failure') return base(item, 'my_prs', { kind: 'checks_failed', check: pr.checks.failing }, null, at);
	if (pr.mergeable === 'conflicting') return base(item, 'my_prs', { kind: 'conflict', base: pr.baseRef }, null, at);
	if (pr.unansweredThreads > 0) return base(item, 'my_prs', { kind: 'unanswered', count: pr.unansweredThreads }, someoneElse(item.lastComment?.author ?? null, viewer), at);
	if (pr.reviewDecision === 'approved' && pr.checks?.state !== 'pending' && pr.mergeable === 'mergeable') {
		return base(item, 'my_prs', { kind: 'approved' }, lastReviewer(item, 'approved'), at);
	}
	return base(item, 'waiting', { kind: 'waiting_review', sinceEpochMs: item.createdAtEpochMs }, item.author, item.createdAtEpochMs);
}

function referenceUrl(thread: GitHubNotificationThread): string {
	const [repo, number] = (thread.subject.reference ?? '').split('#');
	return `https://github.com/${repo}/${thread.subject.type === 'PullRequest' ? 'pull' : 'issues'}/${number}`;
}

/**
 * Builds the Inbox from the download: each item once, in the first group it
 * qualifies for (requests to you beat everything else), sorted by group and
 * newest first. Pure: it ignores triage.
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
		add(base(item, 'asks', { kind: 'mentioned' }, someoneElse(actor, viewer), at));
	}
	for (const item of sources.assigned) {
		const { assignment, lastComment } = item;
		if (assignment === null || !sameLogin(assignment.by, viewer)) {
			add(base(item, 'asks', { kind: 'assigned' }, assignment?.by ?? null, item.updatedAtEpochMs));
		} else if (lastComment !== null && !sameLogin(lastComment.author, viewer) && lastComment.atEpochMs > assignment.atEpochMs) {
			// Assigning it to yourself is not news; what others say afterwards is.
			add(base(item, 'asks', { kind: 'commented' }, lastComment.author, lastComment.atEpochMs));
		}
	}
	for (const item of sources.mine) {
		if (item.pullRequest !== null) add(classifyMine(item, viewer));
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
			lastChangeByViewer: false,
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
				lastChangeByViewer: false,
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

	const changedByViewer = new Set(
		[...sources.reviewRequested, ...sources.mentions, ...sources.assigned, ...sources.mine]
			.filter((i) => i.lastComment !== null && sameLogin(i.lastComment.author, viewer) && i.lastComment.atEpochMs >= i.updatedAtEpochMs - COMMENT_LAG_MS)
			.map((i) => keyOf(i.repository, i.number))
	);
	// The GitHub thread is attached to any item with the same reference, so done and mute can be mirrored to it.
	const items = [...byKey.values()].map((item) => ({
		...item,
		threadId: item.threadId ?? threads.get(item.key.toLowerCase())?.threadId ?? null,
		lastChangeByViewer: changedByViewer.has(item.key)
	}));
	return items.sort((a, b) => INBOX_GROUPS.indexOf(a.group) - INBOX_GROUPS.indexOf(b.group) || b.atEpochMs - a.atEpochMs);
}

/** Saved search result as Inbox items (with no group of its own). */
export function searchResultItems(items: readonly GitHubSearchItem[], viewer: string): readonly InboxItem[] {
	return items.map((item) => {
		const { actor, at } = lastActor(item, viewer);
		return base(item, 'following', { kind: 'search' }, actor, at);
	});
}
