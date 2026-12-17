import { describe, expect, it } from 'vitest';
import type { InboxItem } from '#core/application/github-inbox/inbox-items';
import { age, badge, reasonChip, refOf, returnsAt, snoozeOptions } from '../../../src/ui/github-inbox-format';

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
		threadId: null,
		labels: [],
		assignees: [],
		author: null,
		pullRequest: null,
		...extra
	};
}

describe('Textos del Inbox de GitHub', () => {
	it('el motivo dice a quién se pidió la review y qué check falla', () => {
		expect(reasonChip(item({ kind: 'review_requested', team: null }), NOW)).toEqual({ text: 'Review pedida a ti', tone: 'accent' });
		expect(reasonChip(item({ kind: 'review_requested', team: 'acme/backend' }), NOW).text).toBe('Review pedida a @acme/backend');
		expect(reasonChip(item({ kind: 'checks_failed', check: 'e2e-chrome' }), NOW)).toEqual({ text: 'Checks en rojo: e2e-chrome', tone: 'err' });
		expect(reasonChip(item({ kind: 'mentioned' }, { kind: 'issue' }), NOW).text).toBe('Te mencionó en una issue');
	});

	it('«Esperando review» pasa a aviso a los 3 días y a error a los 5', () => {
		const waiting = (days: number) => reasonChip(item({ kind: 'waiting_review', sinceEpochMs: NOW - days * DAY }), NOW);
		expect(waiting(1)).toEqual({ text: 'Esperando review · 1 d', tone: 'neutral' });
		expect(waiting(3).tone).toBe('warn');
		expect(waiting(5)).toEqual({ text: 'Esperando review · 5 d', tone: 'err' });
	});

	it('antigüedad corta y referencia de release', () => {
		expect([age(NOW - 30_000, NOW), age(NOW - 14 * 60_000, NOW), age(NOW - 2 * 3_600_000, NOW), age(NOW - 5 * DAY, NOW)]).toEqual(['ahora', '14 min', '2 h', '5 d']);
		expect(refOf(item({ kind: 'repo_release' }, { key: 'acme/infra@v2.14.0', repository: 'acme/infra', number: null }))).toBe('acme/infra · v2.14.0');
		expect([badge(3), badge(100)]).toEqual(['3', '99+']);
	});

	it('posponer: esta tarde solo antes de las 17:00; la semana que viene es el lunes', () => {
		const morning = snoozeOptions(new Date(2026, 11, 10, 10, 30));
		expect(morning.map((o) => o.label)).toEqual(['Esta tarde · 17:00', 'Mañana · 09:00', 'La semana que viene · lun 09:00', 'Elegir fecha y hora…']);
		expect(morning[0]!.at).toBe(new Date(2026, 11, 10, 17, 0).getTime());
		expect(morning[2]!.at).toBe(new Date(2026, 11, 14, 9, 0).getTime());
		const evening = snoozeOptions(new Date(2026, 11, 14, 18, 0));
		expect(evening.map((o) => o.label)).toEqual(['Mañana · 09:00', 'La semana que viene · lun 09:00', 'Elegir fecha y hora…']);
		expect(evening[1]!.at).toBe(new Date(2026, 11, 21, 9, 0).getTime());
	});
});

describe('Cuándo vuelve un pospuesto', () => {
	const now = new Date(2026, 11, 17, 20, 0);
	it('hoy, mañana o el día con su nombre, siempre con la hora', () => {
		expect(returnsAt(new Date(2026, 11, 17, 22, 30).getTime(), now)).toBe('hoy a las 22:30');
		expect(returnsAt(new Date(2026, 11, 18, 9, 0).getTime(), now)).toBe('mañana a las 09:00');
		expect(returnsAt(new Date(2026, 11, 21, 9, 0).getTime(), now)).toMatch(/^lun,? 21 dic a las 09:00$/);
	});
});
