import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { GitHubError } from './github';
import type { InboxItem } from '../github-inbox/inbox-items';

/** Issue or PR as a GitHub search returns it, with what the Inbox needs to classify it. */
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
	/** Author and date of the last comment, if any. */
	readonly lastComment: { readonly author: string | null; readonly atEpochMs: number } | null;
	/** Who last assigned the issue (timeline event). */
	readonly assignedBy: string | null;
	/** PRs only (issues get neutral values). */
	readonly pullRequest: {
		readonly isDraft: boolean;
		readonly reviewDecision: 'review_required' | 'changes_requested' | 'approved' | null;
		/** Each reviewer's current verdict, in GitHub's order (plain comments don't count as one). */
		readonly verdicts: readonly { readonly reviewer: string; readonly state: 'changes_requested' | 'approved' }[];
		readonly mergeable: 'mergeable' | 'conflicting' | 'unknown';
		readonly baseRef: string;
		/** Checks of the last commit; `null` if it has none. `failing`: name of the first failing check. */
		readonly checks: { readonly state: 'success' | 'failure' | 'pending'; readonly passed: number; readonly total: number; readonly failing: string | null } | null;
		/** Requested reviewers: people (login) and teams (`org/slug`). */
		readonly reviewRequests: readonly ({ readonly login: string } | { readonly team: string })[];
		/** Unresolved review threads whose last comment is not by the PR author. */
		readonly unansweredThreads: number;
		/** Issues the PR closes on merge ("Closes owner/repo#n", or linked under "Development"). */
		readonly linkedIssues: readonly { readonly repository: string; readonly number: number; readonly title: string; readonly url: string }[];
	} | null;
}

/** GitHub notification thread (REST). */
export interface GitHubNotificationThread {
	readonly threadId: string;
	readonly reason: string;
	readonly unread: boolean;
	readonly updatedAtEpochMs: number;
	readonly lastReadAtEpochMs: number | null;
	readonly subject: {
		readonly type: string;
		readonly title: string;
		/** `owner/repo#n` of the issue or PR; `null` for other types (releases, discussions…). */
		readonly reference: string | null;
	};
	readonly repository: string;
}

/** Release published in a watched repo. */
export interface GitHubRelease {
	readonly repository: string;
	readonly tagName: string;
	readonly name: string;
	readonly url: string;
	readonly author: string | null;
	readonly publishedAtEpochMs: number;
}

/** Search result: the total GitHub reports and the first page. */
export interface GitHubSearchPage {
	readonly total: number;
	readonly items: readonly GitHubSearchItem[];
}

/** What the Inbox asks GitHub for. */
export interface GitHubInboxPort {
	/** Search in GitHub syntax (`is:pr review-requested:@me`), newest first. */
	search(query: string, first: number): AsyncResult<GitHubSearchPage, GitHubError>;
	/**
	 * Unread and recent notifications. `null` if the token cannot read them
	 * (a fine-grained one: GitHub answers 403).
	 */
	notifications(sinceEpochMs: number): AsyncResult<readonly GitHubNotificationThread[] | null, GitHubError>;
	/** Marks the thread as done on GitHub (it leaves the GitHub inbox). */
	markThreadDone(threadId: string): AsyncResult<void, GitHubError>;
	/** Unsubscribes from the thread on GitHub. */
	muteThread(threadId: string): AsyncResult<void, GitHubError>;
	/** Releases published in the repo since that date. */
	releases(repository: string, sinceEpochMs: number): AsyncResult<readonly GitHubRelease[], GitHubError>;
	/** Comments on the issue or PR (by node id) and, if `close`, closes it afterwards. */
	comment(subjectNodeId: string, kind: 'issue' | 'pull_request', body: string, close: boolean): AsyncResult<void, GitHubError>;
}

/** How much noise to take from a watched repo (cumulative levels). */
export type FollowLevel = 'silent' | 'releases' | 'prs' | 'all';
export const FOLLOW_LEVELS: readonly FollowLevel[] = ['silent', 'releases', 'prs', 'all'];

export interface FollowedRepository {
	readonly repository: string;
	readonly level: FollowLevel;
}

/** Last Inbox download: shown offline and while refreshing. */
export interface InboxSnapshot {
	readonly fetchedAtEpochMs: number;
	readonly items: readonly InboxItem[];
	/** `false` if the token cannot read GitHub notifications. */
	readonly notificationsAvailable: boolean;
}

export interface InboxSnapshotStore {
	load(): AsyncResult<InboxSnapshot | null, StorageError>;
	save(snapshot: InboxSnapshot): AsyncResult<void, StorageError>;
}

/** Triage state of an item. It lives in Nexus and is mirrored to GitHub when possible. */
export interface InboxTriage {
	readonly key: string;
	/** Marked done at this `updatedAt`; the item comes back if there is a newer update. */
	readonly doneAtVersion: number | null;
	/** When it was marked done (for the "N done today" count). */
	readonly doneAtEpochMs: number | null;
	readonly snoozedUntilEpochMs: number | null;
	readonly muted: boolean;
	/** Seen in Nexus up to this update; `null` = unread. */
	readonly readVersion: number | null;
	/** Action still to be mirrored to GitHub (retried on refresh). */
	readonly remotePending: 'done' | 'mute' | null;
}

export interface InboxTriageRepository {
	all(): AsyncResult<readonly InboxTriage[], StorageError>;
	/** Creates or replaces the item state. */
	save(triage: InboxTriage): AsyncResult<void, StorageError>;
}

export interface FollowedRepositoriesRepository {
	all(): AsyncResult<readonly FollowedRepository[], StorageError>;
	/** Watches the repo at that level (or changes the level if already watched). */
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
