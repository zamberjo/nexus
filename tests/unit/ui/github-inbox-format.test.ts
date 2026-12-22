import { describe, expect, it } from 'vitest';
import type { InboxItem } from '#core/application/github-inbox/inbox-items';
import { badge, byRepository, reasonChip, refOf, returnsAt, snoozeOptions, whyText } from '../../../src/ui/github-inbox-format';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function item(reason: InboxItem['reason'], extra: Partial<InboxItem> = {}): InboxItem {
	return {
		key: 'acme/api#1',
		nodeId: 'X',
		kind: 'pull_request',
		repository: 'acme/api',
		number: 1,
		title: 't',
		url: 'https://github.com/acme/api/pull/1',
		group: 'asks',
		reason,
		actor: null,
		atEpochMs: NOW,
		version: NOW,
		lastChangeByViewer: false,
		threadId: null,
		labels: [],
		assignees: [],
		author: null,
		pullRequest: null,
		...extra
	};
}

describe('GitHub Inbox texts', () => {
	it('the reason says who the review was requested from and which check fails', () => {
		expect(reasonChip(item({ kind: 'review_requested', team: null }), NOW)).toEqual({ text: 'Review pedida a ti', tone: 'accent' });
		expect(reasonChip(item({ kind: 'review_requested', team: 'acme/backend' }), NOW).text).toBe('Review pedida a @acme/backend');
		expect(reasonChip(item({ kind: 'checks_failed', check: 'e2e-chrome' }), NOW)).toEqual({ text: 'Checks en rojo: e2e-chrome', tone: 'err' });
		expect(reasonChip(item({ kind: 'mentioned' }, { kind: 'issue' }), NOW).text).toBe('Te mencionó en una issue');
	});

	it('names who assigned the issue or commented on it', () => {
		const commented = item({ kind: 'commented' }, { kind: 'issue', actor: 'jlopez' });
		expect([reasonChip(commented, NOW).text, whyText(commented)]).toEqual(['Comentario nuevo', '@jlopez comentó en una issue que tienes asignada']);
		expect(whyText(item({ kind: 'assigned' }, { actor: 'asantos' }))).toBe('@asantos te asignó esta issue');
	});

	it('«Esperando review» turns into a warning after 3 days and an error after 5', () => {
		const waiting = (days: number) => reasonChip(item({ kind: 'waiting_review', sinceEpochMs: NOW - days * DAY }), NOW);
		expect(waiting(1)).toEqual({ text: 'Esperando review · 1 d', tone: 'neutral' });
		expect(waiting(3).tone).toBe('warn');
		expect(waiting(5)).toEqual({ text: 'Esperando review · 5 d', tone: 'err' });
	});

	it('release reference and counter', () => {
		expect(refOf(item({ kind: 'repo_release' }, { key: 'acme/infra@v2.14.0', repository: 'acme/infra', number: null }))).toBe('acme/infra · v2.14.0');
		expect([badge(3), badge(100)]).toEqual(['3', '99+']);
	});

	it('snooze: this afternoon only before 17:00; next week is Monday', () => {
		const morning = snoozeOptions(new Date(2026, 11, 10, 10, 30));
		expect(morning.map((o) => o.label)).toEqual(['Esta tarde · 17:00', 'Mañana · 09:00', 'La semana que viene · lun 09:00', 'Elegir fecha y hora…']);
		expect(morning[0]!.at).toBe(new Date(2026, 11, 10, 17, 0).getTime());
		expect(morning[2]!.at).toBe(new Date(2026, 11, 14, 9, 0).getTime());
		const evening = snoozeOptions(new Date(2026, 11, 14, 18, 0));
		expect(evening.map((o) => o.label)).toEqual(['Mañana · 09:00', 'La semana que viene · lun 09:00', 'Elegir fecha y hora…']);
		expect(evening[1]!.at).toBe(new Date(2026, 11, 21, 9, 0).getTime());
	});
});

describe('A group split by repository', () => {
	it('sorts repositories by name, keeps the order inside and counts unread', () => {
		const entry = (key: string, unread: boolean) => ({ item: item({ kind: 'mentioned' }, { key, repository: key.split('#')[0]! }), unread, urgent: false, queued: false });
		const split = byRepository([entry('acme/web#3', true), entry('acme/api#2', false), entry('acme/web#1', true)]);
		expect(split.map((r) => [r.repository, r.entries.map((e) => e.item.key), r.unread])).toEqual([
			['acme/api', ['acme/api#2'], 0],
			['acme/web', ['acme/web#3', 'acme/web#1'], 2]
		]);
		expect(byRepository([])).toEqual([]);
	});
});

describe('When a snoozed item comes back', () => {
	const now = new Date(2026, 11, 17, 20, 0);
	it('today, tomorrow or the day by name, always with the time', () => {
		expect(returnsAt(new Date(2026, 11, 17, 22, 30).getTime(), now)).toBe('hoy a las 22:30');
		expect(returnsAt(new Date(2026, 11, 18, 9, 0).getTime(), now)).toBe('mañana a las 09:00');
		expect(returnsAt(new Date(2026, 11, 21, 9, 0).getTime(), now)).toMatch(/^lun,? 21 dic a las 09:00$/);
	});
});
