import type { InboxTriage } from '../ports/github-inbox';
import { INBOX_GROUPS, type InboxGroup, type InboxItem } from './inbox-items';

/** A visible item with its Nexus state. */
export interface InboxEntry {
	readonly item: InboxItem;
	readonly unread: boolean;
	/** Unread mention or review request: counts in the highlighted badge and may notify. */
	readonly urgent: boolean;
	/** Done or muted while offline: still to be mirrored to GitHub. */
	readonly queued: boolean;
}

/** A snoozed item, with the time it comes back. */
export interface SnoozedEntry {
	readonly entry: InboxEntry;
	readonly untilEpochMs: number;
}

export interface InboxView {
	readonly entries: readonly InboxEntry[];
	readonly counts: Readonly<Record<InboxGroup, number>>;
	readonly unread: number;
	readonly urgent: number;
	/** Snoozed items not back yet: when the first returns, and each with its time (soonest first). */
	readonly snoozed: { readonly count: number; readonly nextEpochMs: number | null; readonly entries: readonly SnoozedEntry[] };
	/** Marked done since `dayStartEpochMs`. */
	readonly doneToday: number;
}

/** Whether triage still hides it: done (until it changes), snoozed (until its time) or muted. */
export function isHidden(item: InboxItem, triage: InboxTriage | undefined, nowEpochMs: number): boolean {
	if (triage === undefined) return false;
	if (triage.muted) return true;
	if (triage.snoozedUntilEpochMs !== null && triage.snoozedUntilEpochMs > nowEpochMs) return true;
	return triage.doneAtVersion !== null && item.version <= triage.doneAtVersion;
}

/** Marked unread by hand: unlike `null`, it also applies when the last change is the viewer's. */
export const NEVER_READ = 0;

export function isUnread(item: InboxItem, triage: InboxTriage | undefined): boolean {
	const read = triage?.readVersion ?? null;
	if (item.lastChangeByViewer && read !== NEVER_READ) return false;
	return read === null || item.version > read;
}

export function isUrgent(item: InboxItem, unread: boolean): boolean {
	return unread && item.group === 'asks' && (item.reason.kind === 'review_requested' || item.reason.kind === 'mentioned');
}

export function withoutOthersDrafts(items: readonly InboxItem[], viewer: string): readonly InboxItem[] {
	return items.filter((item) => item.pullRequest?.draft !== true || item.author?.toLowerCase() === viewer.toLowerCase());
}

/** Urgent entries that were not already urgent, at the same version, in the previous view. */
export function newlyUrgent(previous: InboxView, current: InboxView): readonly InboxEntry[] {
	const known = new Set(previous.entries.filter((e) => e.urgent).map((e) => `${e.item.key} ${e.item.version}`));
	return current.entries.filter((e) => e.urgent && !known.has(`${e.item.key} ${e.item.version}`));
}

/** What the Inbox shows now: applies triage and counts per group, unread and urgent. */
export function buildInboxView(items: readonly InboxItem[], triage: readonly InboxTriage[], nowEpochMs: number, dayStartEpochMs: number): InboxView {
	const byKey = new Map(triage.map((t) => [t.key, t]));
	const entries: InboxEntry[] = [];
	const snoozedEntries: SnoozedEntry[] = [];
	for (const item of items) {
		const t = byKey.get(item.key);
		const unread = isUnread(item, t);
		const entry = { item, unread, urgent: isUrgent(item, unread), queued: t?.remotePending !== null && t?.remotePending !== undefined };
		if (!isHidden(item, t, nowEpochMs)) entries.push(entry);
		else if (t !== undefined && !t.muted && t.snoozedUntilEpochMs !== null && t.snoozedUntilEpochMs > nowEpochMs) snoozedEntries.push({ entry, untilEpochMs: t.snoozedUntilEpochMs });
	}
	snoozedEntries.sort((a, b) => a.untilEpochMs - b.untilEpochMs);
	const counts = Object.fromEntries(INBOX_GROUPS.map((g) => [g, entries.filter((e) => e.item.group === g).length])) as Record<InboxGroup, number>;
	const snoozed = triage.filter((t) => t.snoozedUntilEpochMs !== null && t.snoozedUntilEpochMs > nowEpochMs && !t.muted);
	return {
		entries,
		counts,
		unread: entries.filter((e) => e.unread).length,
		urgent: entries.filter((e) => e.urgent).length,
		snoozed: { count: snoozed.length, nextEpochMs: snoozed.length === 0 ? null : Math.min(...snoozed.map((t) => t.snoozedUntilEpochMs!)), entries: snoozedEntries },
		doneToday: triage.filter((t) => t.doneAtEpochMs !== null && t.doneAtEpochMs >= dayStartEpochMs && t.doneAtVersion !== null).length
	};
}
