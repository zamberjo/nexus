import type { InboxGroup, InboxItem, InboxReason } from '#core/application/github-inbox/inbox-items';
import type { InboxEntry } from '#core/application/github-inbox/inbox-view';
import { t } from './i18n';

/** Label and tone of each Inbox group, in order (1–4). */
export const GROUP_INFO: Readonly<Record<InboxGroup, { title: string; chip: string; nav: string; subtitle: string; number: number }>> = {
	asks: { title: t('githubInbox.groups.asks.title'), chip: t('githubInbox.groups.asks.chip'), nav: t('githubInbox.groups.asks.nav'), subtitle: t('githubInbox.groups.asks.subtitle'), number: 1 },
	my_prs: { title: t('githubInbox.groups.myPrs.title'), chip: t('githubInbox.groups.myPrs.chip'), nav: t('githubInbox.groups.myPrs.nav'), subtitle: t('githubInbox.groups.myPrs.subtitle'), number: 2 },
	waiting: { title: t('githubInbox.groups.waiting.title'), chip: t('githubInbox.groups.waiting.chip'), nav: t('githubInbox.groups.waiting.nav'), subtitle: t('githubInbox.groups.waiting.subtitle'), number: 3 },
	following: { title: t('githubInbox.groups.following.title'), chip: t('githubInbox.groups.following.chip'), nav: t('githubInbox.groups.following.nav'), subtitle: t('githubInbox.groups.following.subtitle'), number: 4 }
};

export type ReasonTone = 'accent' | 'err' | 'warn' | 'ok' | 'neutral';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days waited since `since`. */
export function waitingDays(sinceEpochMs: number, nowEpochMs: number): number {
	return Math.max(0, Math.floor((nowEpochMs - sinceEpochMs) / DAY_MS));
}

/** Reason chip: the design's literal text and its tone. «Esperando review» escalates to warning at 3 days and to error at 5. */
export function reasonChip(item: InboxItem, nowEpochMs: number): { text: string; tone: ReasonTone } {
	const r: InboxReason = item.reason;
	switch (r.kind) {
		case 'review_requested':
			return { text: r.team === null ? t('githubInbox.reasons.reviewRequestedYou') : t('githubInbox.reasons.reviewRequestedTeam', { team: r.team }), tone: 'accent' };
		case 'mentioned':
			return { text: item.kind === 'issue' ? t('githubInbox.reasons.mentionedIssue') : t('githubInbox.reasons.mentionedPr'), tone: 'accent' };
		case 'assigned':
			return { text: t('githubInbox.reasons.assigned'), tone: 'accent' };
		case 'commented':
			return { text: t('githubInbox.reasons.commented'), tone: 'accent' };
		case 'changes_requested':
			return { text: t('githubInbox.reasons.changesRequested'), tone: 'err' };
		case 'checks_failed':
			return { text: r.check === null ? t('githubInbox.reasons.checksFailed') : t('githubInbox.reasons.checksFailedNamed', { check: r.check }), tone: 'err' };
		case 'conflict':
			return { text: t('githubInbox.reasons.conflict', { base: r.base }), tone: 'err' };
		case 'approved':
			return { text: t('githubInbox.reasons.approved'), tone: 'ok' };
		case 'unanswered':
			return { text: t('githubInbox.reasons.unanswered', r.count), tone: 'warn' };
		case 'draft':
			return { text: t('githubInbox.reasons.draft'), tone: 'neutral' };
		case 'waiting_review': {
			const days = waitingDays(r.sinceEpochMs, nowEpochMs);
			return { text: days === 0 ? t('githubInbox.reasons.waitingReviewToday') : t('githubInbox.reasons.waitingReviewDays', { days }), tone: days >= 5 ? 'err' : days >= 3 ? 'warn' : 'neutral' };
		}
		case 'thread':
			return { text: t('githubInbox.reasons.thread'), tone: 'neutral' };
		case 'repo_release':
			return { text: t('githubInbox.reasons.repoRelease'), tone: 'neutral' };
		case 'repo_pr_opened':
			return { text: t('githubInbox.reasons.repoPrOpened'), tone: 'neutral' };
		case 'repo_pr_merged':
			return { text: t('githubInbox.reasons.repoPrMerged'), tone: 'neutral' };
		case 'repo_issue_opened':
			return { text: t('githubInbox.reasons.repoIssueOpened'), tone: 'neutral' };
		case 'search':
			return { text: item.kind === 'issue' ? t('githubInbox.kinds.issue') : t('githubInbox.kinds.pullRequest'), tone: 'neutral' };
	}
}

/** The «Por qué lo ves» sentence in the detail. */
export function whyText(item: InboxItem): string {
	const who = item.actor === null ? t('githubInbox.why.someone') : `@${item.actor}`;
	switch (item.reason.kind) {
		case 'review_requested':
			return item.reason.team === null ? t('githubInbox.why.reviewRequested', { who }) : t('githubInbox.why.reviewRequestedTeam', { who, team: item.reason.team });
		case 'mentioned':
			return t('githubInbox.why.mentioned', { who });
		case 'assigned':
			return t('githubInbox.why.assigned', { who });
		case 'commented':
			return t('githubInbox.why.commented', { who });
		case 'changes_requested':
			return t('githubInbox.why.changesRequested', { who });
		case 'checks_failed':
			return t('githubInbox.why.checksFailed');
		case 'conflict':
			return t('githubInbox.why.conflict', { base: item.reason.base });
		case 'approved':
			return t('githubInbox.why.approved');
		case 'unanswered':
			return t('githubInbox.why.unanswered');
		case 'draft':
			return t('githubInbox.why.draft');
		case 'waiting_review':
			return t('githubInbox.why.waitingReview');
		case 'thread':
			return t('githubInbox.why.thread');
		case 'repo_release':
		case 'repo_pr_opened':
		case 'repo_pr_merged':
		case 'repo_issue_opened':
			return t('githubInbox.why.followedRepo', { repo: item.repository });
		case 'search':
			return t('githubInbox.why.search');
	}
}

/** What one repository has in a group, in the group's order. */
export interface RepositoryEntries {
	readonly repository: string;
	readonly entries: readonly InboxEntry[];
	readonly unread: number;
}

/** Splits a group by repository, by name: triaging an item must not move the other repositories around. */
export function byRepository(entries: readonly InboxEntry[]): readonly RepositoryEntries[] {
	const repositories = new Map<string, InboxEntry[]>();
	for (const entry of entries) {
		const list = repositories.get(entry.item.repository);
		if (list === undefined) repositories.set(entry.item.repository, [entry]);
		else list.push(entry);
	}
	return [...repositories]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([repository, list]) => ({ repository, entries: list, unread: list.filter((e) => e.unread).length }));
}

/** Reference shown on the row: `owner/repo#n`, or `owner/repo · tag` for a release. */
export function refOf(item: InboxItem): string {
	return item.number === null ? `${item.repository} · ${item.key.split('@')[1] ?? ''}` : `${item.repository}#${item.number}`;
}

export interface SnoozeOption {
	readonly label: string;
	/** `null`: the user has to pick a date and time. */
	readonly at: number | null;
}

/**
 * «Posponer» options in local time: this afternoon at 17:00 (if it hasn't
 * passed yet), tomorrow at 09:00, next Monday at 09:00, and pick one.
 */
export function snoozeOptions(now: Date): readonly SnoozeOption[] {
	const at = (days: number, hour: number) => {
		const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0, 0);
		return d.getTime();
	};
	const options: SnoozeOption[] = [];
	if (now.getHours() < 17) options.push({ label: t('githubInbox.snooze.thisAfternoon'), at: at(0, 17) });
	options.push({ label: t('githubInbox.snooze.tomorrow'), at: at(1, 9) });
	const toMonday = ((8 - now.getDay()) % 7) || 7;
	options.push({ label: t('githubInbox.snooze.nextWeek'), at: at(toMonday, 9) });
	options.push({ label: t('githubInbox.snooze.pick'), at: null });
	return options;
}

/** «99+» from 100 up. */
export function badge(count: number): string {
	return count > 99 ? '99+' : String(count);
}

/** When a snoozed item comes back: «hoy a las 17:00», «mañana a las 09:00» or «lun 21 dic a las 09:00». */
export function returnsAt(untilEpochMs: number, now: Date): string {
	const until = new Date(untilEpochMs);
	const clock = `${String(until.getHours()).padStart(2, '0')}:${String(until.getMinutes()).padStart(2, '0')}`;
	const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const days = Math.round((startOf(until) - startOf(now)) / 86_400_000);
	if (days === 0) return t('githubInbox.returnsAt.today', { time: clock });
	if (days === 1) return t('githubInbox.returnsAt.tomorrow', { time: clock });
	return t('githubInbox.returnsAt.other', { date: until.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }), time: clock });
}
