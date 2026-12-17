import type { InboxTriage } from '../ports/github-inbox';
import { INBOX_GROUPS, type InboxGroup, type InboxItem } from './inbox-items';

/** Un elemento visible con su estado en Nexus. */
export interface InboxEntry {
	readonly item: InboxItem;
	readonly unread: boolean;
	/** Mención o review pedida sin leer: cuenta en el número resaltado y puede avisar. */
	readonly urgent: boolean;
	/** Hecho o silenciado sin red: falta reflejarlo en GitHub. */
	readonly queued: boolean;
}

/** Un elemento pospuesto, con la hora a la que vuelve. */
export interface SnoozedEntry {
	readonly entry: InboxEntry;
	readonly untilEpochMs: number;
}

export interface InboxView {
	readonly entries: readonly InboxEntry[];
	readonly counts: Readonly<Record<InboxGroup, number>>;
	readonly unread: number;
	readonly urgent: number;
	/** Pospuestos que aún no han vuelto, cuándo vuelve el primero y cada uno con su hora (el más cercano antes). */
	readonly snoozed: { readonly count: number; readonly nextEpochMs: number | null; readonly entries: readonly SnoozedEntry[] };
	/** Marcados como hechos desde `dayStartEpochMs`. */
	readonly doneToday: number;
}

/** ¿Sigue oculto por el triaje? Hecho (hasta que cambie), pospuesto (hasta la hora) o silenciado. */
export function isHidden(item: InboxItem, triage: InboxTriage | undefined, nowEpochMs: number): boolean {
	if (triage === undefined) return false;
	if (triage.muted) return true;
	if (triage.snoozedUntilEpochMs !== null && triage.snoozedUntilEpochMs > nowEpochMs) return true;
	return triage.doneAtVersion !== null && item.version <= triage.doneAtVersion;
}

export function isUnread(item: InboxItem, triage: InboxTriage | undefined): boolean {
	const read = triage?.readVersion ?? null;
	return read === null || item.version > read;
}

export function isUrgent(item: InboxItem, unread: boolean): boolean {
	return unread && item.group === 'asks' && (item.reason.kind === 'review_requested' || item.reason.kind === 'mentioned');
}

/** Lo que se ve del Inbox ahora: aplica el triaje y cuenta por grupo, sin leer y urgentes. */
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
