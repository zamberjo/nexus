import { err, ok, type AsyncResult } from '../../shared/result';
import { GitHubNotConnectedError, NotFoundError, ValidationError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import type { GitHubError, GitHubIssueConversation, GitHubPort } from '../ports/github';
import type { GitHubConnectionStore } from '../ports/github-connection-store';
import type { SyncScopeStore } from '../ports/sync-scope';
import type { UserPreferencesPort } from '../ports/user-preferences';
import {
	FOLLOW_LEVELS,
	type FollowLevel,
	type FollowedRepositoriesRepository,
	type FollowedRepository,
	type GitHubInboxPort,
	type GitHubSearchItem,
	type InboxSnapshot,
	type InboxSnapshotStore,
	type InboxTriage,
	type InboxTriageRepository,
	type SavedSearch,
	type SavedSearchesRepository
} from '../ports/github-inbox';
import { classifyInbox, searchResultItems, type FollowedActivity, type InboxItem } from './inbox-items';
import { buildInboxView, NEVER_READ, withoutOthersDrafts, type InboxView } from './inbox-view';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Mentions from the last two weeks; assignments and watched-repo activity from the last one. */
const MENTIONS_WINDOW_MS = 14 * DAY_MS;
const RECENT_WINDOW_MS = 7 * DAY_MS;
const PAGE = 30;

/** What the Inbox screen shows. */
export interface GitHubInbox {
	readonly view: InboxView;
	/** When the shown data was downloaded; `null` if never. */
	readonly fetchedAtEpochMs: number | null;
	readonly notificationsAvailable: boolean;
}

const isoDay = (epochMs: number) => new Date(epochMs).toISOString().slice(0, 10);

/** The Inbox from the last download, without calling GitHub: used offline and when the screen opens. */
export class GetGitHubInbox {
	constructor(
		private readonly snapshots: InboxSnapshotStore,
		private readonly triage: InboxTriageRepository,
		private readonly connection: GitHubConnectionStore,
		private readonly preferences: UserPreferencesPort,
		private readonly scopes: SyncScopeStore,
		private readonly clock: ClockPort
	) {}

	async execute(): AsyncResult<GitHubInbox, StorageError> {
		const [snapshot, states, account, preferences, scope] = await Promise.all([this.snapshots.load(), this.triage.all(), this.connection.load(), this.preferences.load(), this.scopes.load()]);
		if (snapshot.isErr()) return err(snapshot.error);
		if (states.isErr()) return err(states.error);
		if (account.isErr()) return err(account.error);
		if (preferences.isErr()) return err(preferences.error);
		if (scope.isErr()) return err(scope.error);
		// Also here, so that a narrower scope applies without waiting for a download.
		const downloaded = (snapshot.value?.items ?? []).filter((i) => scope.value.includes(i.repository));
		const items = preferences.value.hideOthersDrafts && account.value !== null ? withoutOthersDrafts(downloaded, account.value.login) : downloaded;
		const view = buildInboxView(items, states.value, this.clock.now().epochMs, this.clock.dayBounds(this.clock.today()).start.epochMs);
		return ok({ view, fetchedAtEpochMs: snapshot.value?.fetchedAtEpochMs ?? null, notificationsAvailable: snapshot.value?.notificationsAvailable ?? true });
	}
}

/**
 * Downloads from GitHub, within the sync scope, what needs your attention:
 * review requests, mentions,
 * assignments, your open PRs, notifications (if the token allows) and activity
 * in watched repos. Stores it as a snapshot for offline use and, along the way,
 * mirrors to GitHub what was left pending (done or muted while offline).
 */
export class RefreshGitHubInbox {
	constructor(
		private readonly github: GitHubInboxPort,
		private readonly connection: GitHubConnectionStore,
		private readonly follows: FollowedRepositoriesRepository,
		private readonly snapshots: InboxSnapshotStore,
		private readonly triage: InboxTriageRepository,
		private readonly inbox: GetGitHubInbox,
		private readonly scopes: SyncScopeStore,
		private readonly clock: ClockPort
	) {}

	async execute(): AsyncResult<GitHubInbox, GitHubError | StorageError> {
		const account = await this.connection.load();
		if (account.isErr()) return err(account.error);
		if (account.value === null) return err(new GitHubNotConnectedError());
		const follows = await this.follows.all();
		if (follows.isErr()) return err(follows.error);
		const scope = await this.scopes.load();
		if (scope.isErr()) return err(scope.error);
		const now = this.clock.now().epochMs;
		const mentionsSince = isoDay(now - MENTIONS_WINDOW_MS);
		const recentSince = isoDay(now - RECENT_WINDOW_MS);
		const search = async (query: string) => (await this.github.search(query + scope.value.searchQualifiers, PAGE)).map((page) => page.items);

		const [reviewRequested, mentions, assigned, mine, notifications] = await Promise.all([
			search('is:pr is:open archived:false review-requested:@me'),
			search(`is:open archived:false mentions:@me updated:>=${mentionsSince}`),
			search(`is:issue is:open archived:false assignee:@me updated:>=${recentSince}`),
			search('is:pr is:open archived:false author:@me'),
			this.github.notifications(now - MENTIONS_WINDOW_MS)
		]);
		for (const r of [reviewRequested, mentions, assigned, mine, notifications]) if (r.isErr()) return err(r.error);

		const activity: FollowedActivity[] = [];
		for (const follow of follows.value.filter((f) => scope.value.includes(f.repository))) {
			const got = await this.activityOf(follow, now - RECENT_WINDOW_MS, recentSince);
			if (got.isErr()) return err(got.error);
			activity.push(got.value);
		}

		const items = classifyInbox({
			viewer: account.value.login,
			reviewRequested: reviewRequested.unwrapOr([]),
			mentions: mentions.unwrapOr([]),
			assigned: assigned.unwrapOr([]),
			mine: mine.unwrapOr([]),
			notifications: notifications.unwrapOr(null),
			follows: activity
			// Notifications can't be asked for by owner.
		}).filter((i) => scope.value.includes(i.repository));
		const snapshot: InboxSnapshot = { fetchedAtEpochMs: now, items, notificationsAvailable: notifications.unwrapOr(null) !== null };
		const saved = await this.snapshots.save(snapshot);
		if (saved.isErr()) return err(saved.error);
		const pushed = await this.pushPending(items);
		if (pushed.isErr()) return err(pushed.error);
		return this.inbox.execute();
	}

	private async activityOf(follow: FollowedRepository, sinceEpochMs: number, sinceDay: string): AsyncResult<FollowedActivity, GitHubError> {
		const none: readonly GitHubSearchItem[] = [];
		const level = FOLLOW_LEVELS.indexOf(follow.level);
		const repo = `repo:${follow.repository}`;
		const search = async (query: string, from: number) => (level >= from ? (await this.github.search(query, PAGE)).map((p) => p.items) : ok(none));
		const releases = level >= 1 ? await this.github.releases(follow.repository, sinceEpochMs) : ok([]);
		if (releases.isErr()) return err(releases.error);
		const opened = await search(`${repo} is:pr created:>=${sinceDay}`, 2);
		if (opened.isErr()) return err(opened.error);
		const merged = await search(`${repo} is:pr is:merged merged:>=${sinceDay}`, 2);
		if (merged.isErr()) return err(merged.error);
		const issues = await search(`${repo} is:issue created:>=${sinceDay}`, 3);
		if (issues.isErr()) return err(issues.error);
		return ok({ repository: follow.repository, level: follow.level, prsOpened: opened.value, prsMerged: merged.value, issuesOpened: issues.value, releases: releases.value });
	}

	/** Retries on GitHub what was done or muted offline. If GitHub rejects it for any other reason, it is dropped. */
	private async pushPending(items: readonly InboxItem[]): AsyncResult<void, StorageError> {
		const states = await this.triage.all();
		if (states.isErr()) return err(states.error);
		const threads = new Map(items.filter((i) => i.threadId !== null).map((i) => [i.key, i.threadId!]));
		for (const state of states.value) {
			if (state.remotePending === null) continue;
			const thread = threads.get(state.key);
			const sent = thread === undefined ? null : state.remotePending === 'done' ? await this.github.markThreadDone(thread) : await this.github.muteThread(thread);
			if (sent !== null && sent.isErr() && sent.error.kind === 'NetworkError') continue;
			const cleared = await this.triage.save({ ...state, remotePending: null });
			if (cleared.isErr()) return err(cleared.error);
		}
		return ok(undefined);
	}
}

/** Item triage: done, snooze, mute, read or unread. */
export type TriageAction =
	| { readonly kind: 'done' }
	| { readonly kind: 'mute' }
	| { readonly kind: 'snooze'; readonly untilEpochMs: number }
	/** Brings a snoozed item back to the Inbox now. */
	| { readonly kind: 'unsnooze' }
	| { readonly kind: 'read' }
	| { readonly kind: 'unread' }
	/** Undo: restores the previous state the action returned. */
	| { readonly kind: 'restore'; readonly previous: InboxTriage };

export interface TriageResult {
	/** Previous state, for undo. */
	readonly previous: InboxTriage;
	/** Couldn't be mirrored to GitHub for lack of network; retried on refresh. */
	readonly queued: boolean;
}

const blank = (key: string): InboxTriage => ({ key, doneAtVersion: null, doneAtEpochMs: null, snoozedUntilEpochMs: null, muted: false, readVersion: null, remotePending: null });

/**
 * Changes the triage of one or more Inbox items in Nexus and, if an item has
 * a GitHub notification thread, mirrors "done" and "mute" there. Offline, it
 * stays queued.
 */
export class TriageInboxItems {
	constructor(
		private readonly github: GitHubInboxPort,
		private readonly snapshots: InboxSnapshotStore,
		private readonly triage: InboxTriageRepository,
		private readonly clock: ClockPort
	) {}

	async execute(keys: readonly string[], action: TriageAction): AsyncResult<readonly TriageResult[], StorageError | NotFoundError | ValidationError> {
		if (action.kind === 'snooze' && action.untilEpochMs <= this.clock.now().epochMs) return err(new ValidationError('until', 'must be in the future'));
		const [snapshot, states] = await Promise.all([this.snapshots.load(), this.triage.all()]);
		if (snapshot.isErr()) return err(snapshot.error);
		if (states.isErr()) return err(states.error);
		const byKey = new Map(states.value.map((t) => [t.key, t]));
		const items = new Map((snapshot.value?.items ?? []).map((i) => [i.key, i]));
		const results: TriageResult[] = [];
		for (const key of keys) {
			const item = items.get(key);
			if (item === undefined) return err(new NotFoundError('InboxItem', key));
			const previous = byKey.get(key) ?? blank(key);
			let next = this.apply(previous, item, action);
			let queued = false;
			if ((action.kind === 'done' || action.kind === 'mute') && item.threadId !== null) {
				const sent = action.kind === 'done' ? await this.github.markThreadDone(item.threadId) : await this.github.muteThread(item.threadId);
				queued = sent.isErr() && sent.error.kind === 'NetworkError';
				if (queued) next = { ...next, remotePending: action.kind };
			}
			const saved = await this.triage.save(next);
			if (saved.isErr()) return err(saved.error);
			results.push({ previous, queued });
		}
		return ok(results);
	}

	private apply(previous: InboxTriage, item: InboxItem, action: TriageAction): InboxTriage {
		const now = this.clock.now().epochMs;
		switch (action.kind) {
			case 'done':
				return { ...previous, doneAtVersion: item.version, doneAtEpochMs: now, snoozedUntilEpochMs: null, readVersion: item.version };
			case 'mute':
				return { ...previous, muted: true };
			case 'snooze':
				return { ...previous, snoozedUntilEpochMs: action.untilEpochMs };
			case 'unsnooze':
				return { ...previous, snoozedUntilEpochMs: null };
			case 'read':
				return { ...previous, readVersion: item.version };
			case 'unread':
				return { ...previous, readVersion: NEVER_READ };
			case 'restore':
				return action.previous;
		}
	}
}

export class ListFollowedRepositories {
	constructor(private readonly follows: FollowedRepositoriesRepository) {}

	execute(): AsyncResult<readonly FollowedRepository[], StorageError> {
		return this.follows.all();
	}
}

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Watches a repo (`owner/name`) at a noise level, or changes the level; `null` unwatches it. */
export class FollowRepository {
	constructor(private readonly follows: FollowedRepositoriesRepository) {}

	async execute(repository: string, level: FollowLevel | null): AsyncResult<void, StorageError | ValidationError> {
		const repo = repository.trim();
		if (!REPOSITORY.test(repo)) return err(new ValidationError('repository', 'must be owner/name'));
		if (level === null) return this.follows.unfollow(repo);
		if (!FOLLOW_LEVELS.includes(level)) return err(new ValidationError('level', `must be one of ${FOLLOW_LEVELS.join(', ')}`));
		return this.follows.follow({ repository: repo, level });
	}
}

export class ListSavedSearches {
	constructor(private readonly searches: SavedSearchesRepository) {}

	execute(): AsyncResult<readonly SavedSearch[], StorageError> {
		return this.searches.all();
	}
}

/** Saves a named GitHub search (new if `id` is `null`). */
export class SaveSearch {
	constructor(
		private readonly searches: SavedSearchesRepository,
		private readonly ids: IdGeneratorPort
	) {}

	async execute(id: string | null, name: string, query: string): AsyncResult<SavedSearch, StorageError | NotFoundError | ValidationError> {
		const n = name.trim();
		const q = query.trim().replace(/\s+/g, ' ');
		if (n === '' || n.length > 80) return err(new ValidationError('name', 'must have between 1 and 80 characters'));
		if (q === '' || q.length > 256) return err(new ValidationError('query', 'must have between 1 and 256 characters'));
		const search: SavedSearch = { id: id ?? this.ids.next(), name: n, query: q };
		const saved = id === null ? await this.searches.create(search) : await this.searches.update(search);
		return saved.isErr() ? err(saved.error) : ok(search);
	}
}

export class DeleteSavedSearch {
	constructor(private readonly searches: SavedSearchesRepository) {}

	execute(id: string): AsyncResult<void, StorageError> {
		return this.searches.remove(id);
	}
}

/** Runs a GitHub search (a saved one, or one being typed). */
export class RunGitHubSearch {
	constructor(
		private readonly github: GitHubInboxPort,
		private readonly connection: GitHubConnectionStore
	) {}

	async execute(query: string): AsyncResult<{ readonly total: number; readonly items: readonly InboxItem[] }, GitHubError | StorageError | ValidationError> {
		const q = query.trim();
		if (q === '') return err(new ValidationError('query', 'is empty'));
		const account = await this.connection.load();
		if (account.isErr()) return err(account.error);
		if (account.value === null) return err(new GitHubNotConnectedError());
		const page = await this.github.search(q, 50);
		if (page.isErr()) return err(page.error);
		return ok({ total: page.value.total, items: searchResultItems(page.value.items, account.value.login) });
	}
}

/** Comments on an Inbox issue or PR and, if asked, closes it. */
export class CommentOnGitHub {
	constructor(private readonly github: GitHubInboxPort) {}

	async execute(nodeId: string, kind: 'issue' | 'pull_request', body: string, close: boolean): AsyncResult<void, GitHubError | ValidationError> {
		if (body.trim() === '') return err(new ValidationError('body', 'is empty'));
		return this.github.comment(nodeId, kind, body, close);
	}
}

/** Description and comments of an Inbox issue or PR (not stored). */
export class GetGitHubConversation {
	constructor(private readonly github: GitHubPort) {}

	execute(nodeId: string): AsyncResult<GitHubIssueConversation | null, GitHubError> {
		return this.github.issueConversation(nodeId);
	}
}
