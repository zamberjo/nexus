import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNexus, type Nexus } from '#infrastructure/di/container';
import { newlyUrgent, type InboxEntry } from '#core/application/github-inbox/inbox-view';
import { FakeGitHub, type FakeSearchItem } from '../../support/fake-github';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { RecordingBrowser } from '../../support/recording-browser';
import { FixedIdle } from '../../support/fixed-idle';
import { FixedUpdates } from '../../support/fixed-updates';
import { at, day, SequentialIds, TestClock, unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let nexus: Nexus;
let clock: TestClock;
let keychain: InMemoryKeychain;

const NOW = '2026-12-10T12:00:00Z';

function pr(number: number, title: string, extra: Partial<FakeSearchItem> = {}): FakeSearchItem {
	return { type: 'PullRequest', id: `PR_${number}`, number, title, repository: 'acme/api', updatedAt: '2026-12-10T11:00:00Z', author: 'octo-nexus', ...extra };
}

function issue(number: number, title: string, extra: Partial<FakeSearchItem> = {}): FakeSearchItem {
	return { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', updatedAt: '2026-12-10T10:00:00Z', author: 'jlopez', ...extra };
}

const rows = (entries: readonly InboxEntry[]) => entries.map((e) => `${e.item.group} ${e.item.key} ${e.item.reason.kind}`);

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_inbox', { login: 'octo-nexus', name: null });
	keychain = new InMemoryKeychain();
	clock = new TestClock(at(NOW), day(NOW.slice(0, 10)));
	nexus = unwrap(
		await createNexus({
			db: NodeSqliteDatabase.inMemory(),
			clock,
			ids: new SequentialIds(),
			credentials: keychain,
			graphql: new FetchGraphQLTransport(github.url, keychain),
			browser: new RecordingBrowser(),
			idle: new FixedIdle(),
			updates: new FixedUpdates()
		})
	);
	unwrap(await nexus.github.connect.execute('ghp_inbox'));
});
afterEach(() => github.stop());

describe('GitHub Inbox: what needs your attention', () => {
	beforeEach(() => {
		github.searches.push(
			{
				match: 'review-requested:@me',
				items: [
					pr(1230, 'Resumen de facturas', { author: 'asantos', reviewRequests: [{ login: 'octo-nexus' }] }),
					pr(434, 'Extraer worker', { author: 'cperez', reviewRequests: [{ team: 'acme/backend' }] })
				]
			},
			{ match: 'mentions:@me', items: [issue(398, 'Migrar cola de webhooks', { lastComment: { author: 'jlopez', createdAt: '2026-12-10T11:30:00Z' } })] },
			{ match: 'assignee:@me', items: [issue(1236, 'Error 500 en Safari', { assignedBy: 'asantos' }), issue(398, 'Migrar cola de webhooks')] },
			{
				match: 'author:@me',
				items: [
					pr(427, 'Cola con reintentos', { reviewDecision: 'CHANGES_REQUESTED' }),
					pr(1219, 'Paginación por cursor', { checks: { state: 'FAILURE', runs: [{ name: 'unit', conclusion: 'SUCCESS' }, { name: 'e2e-chrome', conclusion: 'FAILURE' }] } }),
					pr(431, 'Redirigir tras SSO', { mergeable: 'CONFLICTING', baseRefName: 'main' }),
					pr(1222, 'Contraste AA', { reviewDecision: 'APPROVED', checks: { state: 'SUCCESS', runs: [{ name: 'unit', conclusion: 'SUCCESS' }] } }),
					pr(433, 'Cachear pnpm', { unresolvedThreadsLastBy: ['cperez', 'cperez', 'octo-nexus'] }),
					pr(1241, 'Skeletons', { isDraft: true }),
					pr(436, 'Guía de webhooks', { createdAt: '2026-12-07T09:00:00Z' })
				]
			}
		);
	});

	it('splits into groups: what is asked of you, your PRs that need action and what is waiting', async () => {
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect(rows(inbox.view.entries)).toEqual([
			'asks acme/api#398 mentioned',
			'asks acme/api#1230 review_requested',
			'asks acme/api#434 review_requested',
			'asks acme/api#1236 assigned',
			'my_prs acme/api#427 changes_requested',
			'my_prs acme/api#1219 checks_failed',
			'my_prs acme/api#431 conflict',
			'my_prs acme/api#1222 approved',
			'my_prs acme/api#433 unanswered',
			'waiting acme/api#1241 draft',
			'waiting acme/api#436 waiting_review'
		]);
		const reason = (key: string) => inbox.view.entries.find((e) => e.item.key === key)!.item;
		expect(reason('acme/api#434').reason).toEqual({ kind: 'review_requested', team: 'acme/backend' });
		expect(reason('acme/api#1230').reason).toEqual({ kind: 'review_requested', team: null });
		expect(reason('acme/api#1219').reason).toEqual({ kind: 'checks_failed', check: 'e2e-chrome' });
		expect(reason('acme/api#433').reason).toEqual({ kind: 'unanswered', count: 2 });
		expect(reason('acme/api#1236').actor).toBe('asantos');
		expect(reason('acme/api#398').actor).toBe('jlopez');
		expect(inbox.view.counts).toEqual({ asks: 4, my_prs: 5, waiting: 2, following: 0 });
	});

	it('who asked for it is the reviewer, never you, even if the last comment is yours', async () => {
		const mine = { lastComment: { author: 'Octo-Nexus', createdAt: '2026-12-10T11:30:00Z' } };
		const review = (author: string, state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED') => ({ author, state, createdAt: '2026-12-10T10:00:00Z', bodyHtml: '' });
		github.searches.splice(
			0,
			github.searches.length,
			{ match: 'mentions:@me', items: [issue(398, 'Migrar cola', { ...mine, author: 'octo-nexus' })] },
			{
				match: 'author:@me',
				items: [
					pr(427, 'Cola', { ...mine, reviewDecision: 'CHANGES_REQUESTED', reviews: [review('jlopez', 'CHANGES_REQUESTED'), review('cperez', 'APPROVED'), review('jlopez', 'COMMENTED')] }),
					pr(1222, 'Contraste', { ...mine, reviewDecision: 'APPROVED', reviews: [review('cperez', 'APPROVED')] }),
					pr(433, 'Cachear', { ...mine, unresolvedThreadsLastBy: ['cperez'] })
				]
			}
		);
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect(Object.fromEntries(inbox.view.entries.map((e) => [e.item.key, e.item.actor]))).toEqual({
			'acme/api#398': null,
			'acme/api#427': 'jlopez',
			'acme/api#1222': 'cperez',
			'acme/api#433': null
		});
	});

	it('an unread mention or review request is urgent; an assignment is not', async () => {
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect([inbox.view.urgent, inbox.view.unread]).toEqual([3, 11]);
		unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'read' }));
		const after = unwrap(await nexus.inbox.get.execute());
		expect([after.view.urgent, after.view.unread]).toEqual([2, 10]);
	});

	it('only what became urgent since the previous view is new: not the rest, nor the same item again', async () => {
		const before = unwrap(await nexus.inbox.refresh.execute()).view;
		expect(newlyUrgent(before, unwrap(await nexus.inbox.refresh.execute()).view)).toEqual([]);
		github.searches[0]!.items.push(pr(1300, 'Nueva', { author: 'asantos', reviewRequests: [{ login: 'octo-nexus' }] }));
		github.searches[1]!.items[0] = issue(398, 'Migrar cola de webhooks', { updatedAt: '2026-12-10T11:55:00Z' });
		github.searches[2]!.items.push(issue(1400, 'Asignada', { assignedBy: 'asantos' }));
		const after = unwrap(await nexus.inbox.refresh.execute()).view;
		expect(newlyUrgent(before, after).map((x) => x.item.key).sort()).toEqual(['acme/api#1300', 'acme/api#398']);
	});

	it('the copy is saved: offline, the last download is shown', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		await github.stop();
		expect(unwrapErr(await nexus.inbox.refresh.execute()).kind).toBe('NetworkError');
		const offline = unwrap(await nexus.inbox.get.execute());
		expect(offline.view.entries).toHaveLength(11);
		expect(offline.fetchedAtEpochMs).toBe(at(NOW).epochMs);
		github = await FakeGitHub.start();
	});
});

describe('GitHub Inbox: what you did yourself', () => {
	const ASSIGNED = '2026-12-10T09:00:00Z';
	const comment = (author: string, createdAt: string) => ({ lastComment: { author, createdAt }, updatedAt: createdAt });

	it('an issue you assigned to yourself only shows once someone else comments on it afterwards', async () => {
		const own = { assignedBy: 'Octo-Nexus', assignedAt: ASSIGNED };
		github.searches.push({
			match: 'assignee:@me',
			items: [
				issue(1, 'Sin novedades', own),
				issue(2, 'Comentada antes de asignármela', { ...own, ...comment('jlopez', '2026-12-10T08:00:00Z') }),
				issue(3, 'Comentada por mí', { ...own, ...comment('octo-nexus', '2026-12-10T10:00:00Z') }),
				issue(4, 'Comentada por otra persona', { ...own, ...comment('jlopez', '2026-12-10T10:00:00Z') }),
				issue(5, 'Asignada por otra persona', { assignedBy: 'asantos' })
			]
		});
		const { view } = unwrap(await nexus.inbox.refresh.execute());
		expect(view.entries.map((e) => [e.item.key, e.item.reason.kind, e.item.actor]).sort()).toEqual([
			['acme/api#4', 'commented', 'jlopez'],
			['acme/api#5', 'assigned', 'asantos']
		]);
	});

	it('your comment leaves the item read, until someone else answers or you mark it unread', async () => {
		const mention = (author: string, createdAt: string) => issue(398, 'Migrar cola', comment(author, createdAt));
		github.searches.push({ match: 'mentions:@me', items: [mention('octo-nexus', '2026-12-10T10:00:00Z')] });
		const unread = async () => unwrap(await nexus.inbox.refresh.execute()).view.entries.map((e) => e.unread);
		expect(await unread()).toEqual([false]);
		unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'unread' }));
		expect(await unread()).toEqual([true]);
		unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'read' }));
		github.searches[0]!.items[0] = mention('jlopez', '2026-12-10T11:00:00Z');
		expect(await unread()).toEqual([true]);
	});
});

describe("GitHub Inbox: other people's drafts", () => {
	beforeEach(() => {
		const toMe = { reviewRequests: [{ login: 'octo-nexus' }] };
		github.searches.push(
			{ match: 'review-requested:@me', items: [pr(1, 'Borrador ajeno', { ...toMe, author: 'asantos', isDraft: true }), pr(2, 'Lista para revisar', { ...toMe, author: 'asantos' })] },
			{ match: 'mentions:@me', items: [pr(3, 'Mi borrador con mención', { author: 'Octo-Nexus', isDraft: true })] },
			{ match: 'author:@me', items: [pr(4, 'Mi borrador', { isDraft: true })] }
		);
	});
	const keys = (entries: readonly InboxEntry[]) => entries.map((e) => e.item.key).sort();

	it('show by default', async () => {
		expect(keys(unwrap(await nexus.inbox.refresh.execute()).view.entries)).toEqual(['acme/api#1', 'acme/api#2', 'acme/api#3', 'acme/api#4']);
	});

	it('with the preference on they neither show nor count, without asking GitHub again; yours stay', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		const requests = github.requests.length;
		unwrap(await nexus.preferences.update.execute({ hideOthersDrafts: true }));
		const { view } = unwrap(await nexus.inbox.get.execute());
		expect(github.requests.length).toBe(requests);
		expect(keys(view.entries)).toEqual(['acme/api#2', 'acme/api#3', 'acme/api#4']);
		expect([view.counts.asks, view.unread]).toEqual([2, 3]);
	});

	it('a hidden draft appears once it is ready for review', async () => {
		unwrap(await nexus.preferences.update.execute({ hideOthersDrafts: true }));
		unwrap(await nexus.inbox.refresh.execute());
		github.searches[0]!.items[0] = pr(1, 'Borrador ajeno', { author: 'asantos', reviewRequests: [{ login: 'octo-nexus' }] });
		expect(keys(unwrap(await nexus.inbox.refresh.execute()).view.entries)).toContain('acme/api#1');
	});
});

describe('GitHub Inbox: triage', () => {
	beforeEach(() => {
		github.searches.push({ match: 'mentions:@me', items: [issue(398, 'Migrar cola'), issue(421, 'Rate limit')] });
		github.notifications.push({ id: '9001', reason: 'mention', unread: true, updatedAt: '2026-12-10T10:00:00Z', subject: { title: 'Migrar cola', type: 'Issue', repository: 'acme/api', number: 398 } });
	});

	it('done removes it and marks it done on GitHub; it comes back unread if there is new activity', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		const [result] = unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'done' }));
		expect(result!.queued).toBe(false);
		expect(github.threadActions).toEqual([{ action: 'done', threadId: '9001' }]);
		expect(rows(unwrap(await nexus.inbox.get.execute()).view.entries)).toEqual(['asks acme/api#421 mentioned']);
		expect(unwrap(await nexus.inbox.get.execute()).view.doneToday).toBe(1);

		github.searches[0]!.items[0] = issue(398, 'Migrar cola', { updatedAt: '2026-12-10T11:59:00Z' });
		const back = unwrap(await nexus.inbox.refresh.execute());
		expect(back.view.entries.find((e) => e.item.key === 'acme/api#398')?.unread).toBe(true);
	});

	it('undo restores the previous state', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		const [result] = unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'done' }));
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'restore', previous: result!.previous }));
		expect(unwrap(await nexus.inbox.get.execute()).view.entries).toHaveLength(2);
	});

	it('snoozing hides it until the chosen time', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'snooze', untilEpochMs: at('2026-12-10T17:00:00Z').epochMs }));
		const snoozed = unwrap(await nexus.inbox.get.execute()).view;
		expect(snoozed.entries).toHaveLength(1);
		expect([snoozed.snoozed.count, snoozed.snoozed.nextEpochMs]).toEqual([1, at('2026-12-10T17:00:00Z').epochMs]);
		expect(snoozed.snoozed.entries.map((s) => [s.entry.item.key, s.untilEpochMs])).toEqual([['acme/api#421', at('2026-12-10T17:00:00Z').epochMs]]);
		clock.set('2026-12-10T17:00:01Z');
		expect(unwrap(await nexus.inbox.get.execute()).view.entries).toHaveLength(2);
		expect(unwrapErr(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'snooze', untilEpochMs: at('2026-12-10T08:00:00Z').epochMs })).kind).toBe('ValidationError');
	});

	it('a snoozed item can be returned to the Inbox before its time', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'snooze', untilEpochMs: at('2026-12-11T09:00:00Z').epochMs }));
		expect(unwrap(await nexus.inbox.get.execute()).view.entries).toHaveLength(1);
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'unsnooze' }));
		const view = unwrap(await nexus.inbox.get.execute()).view;
		expect(view.entries).toHaveLength(2);
		expect(view.snoozed.count).toBe(0);
		expect(view.snoozed.entries).toEqual([]);
	});

	it('muting hides it for good and unsubscribes from the thread on GitHub', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'mute' }));
		expect(github.threadActions).toEqual([{ action: 'muted', threadId: '9001' }]);
		github.searches[0]!.items[0] = issue(398, 'Migrar cola', { updatedAt: '2026-12-10T11:59:00Z' });
		expect(rows(unwrap(await nexus.inbox.refresh.execute()).view.entries)).toEqual(['asks acme/api#421 mentioned']);
	});

	it('offline it is queued and sent to GitHub on the next refresh', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		const url = github.url;
		await github.stop();
		const [result] = unwrap(await nexus.inbox.triage.execute(['acme/api#398'], { kind: 'done' }));
		expect(result!.queued).toBe(true);
		// Same port: the transport points at the URL of the GitHub that is down.
		github = await FakeGitHub.startAt(url);
		github.acceptToken('ghp_inbox', { login: 'octo-nexus', name: null });
		github.notifications.push({ id: '9001', reason: 'mention', unread: true, updatedAt: '2026-12-10T10:00:00Z', subject: { title: 'Migrar cola', type: 'Issue', repository: 'acme/api', number: 398 } });
		const after = unwrap(await nexus.inbox.refresh.execute());
		expect(github.threadActions).toEqual([{ action: 'done', threadId: '9001' }]);
		expect(after.view.entries.some((e) => e.queued)).toBe(false);
	});

	it('marking as unread stays in Nexus', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'read' }));
		expect(unwrap(await nexus.inbox.get.execute()).view.entries.find((e) => e.item.key === 'acme/api#421')?.unread).toBe(false);
		unwrap(await nexus.inbox.triage.execute(['acme/api#421'], { kind: 'unread' }));
		expect(unwrap(await nexus.inbox.get.execute()).view.entries.find((e) => e.item.key === 'acme/api#421')?.unread).toBe(true);
	});
});

describe('GitHub Inbox: following', () => {
	it('notification threads that do not appear in another group go to Following', async () => {
		github.notifications.push(
			{ id: '1', reason: 'subscribed', unread: true, updatedAt: '2026-12-09T10:00:00Z', subject: { title: 'Documentar /v2/orders', type: 'Issue', repository: 'acme/api', number: 390 } },
			{ id: '2', reason: 'subscribed', unread: false, updatedAt: '2026-12-09T10:00:00Z', subject: { title: 'Ya leída', type: 'Issue', repository: 'acme/api', number: 391 } }
		);
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect(rows(inbox.view.entries)).toEqual(['following acme/api#390 thread']);
		expect(inbox.view.entries[0]!.item.url).toBe('https://github.com/acme/api/issues/390');
		expect(inbox.notificationsAvailable).toBe(true);
	});

	it('with a token that cannot read notifications, the rest works and the user is told', async () => {
		github.notificationsForbidden = true;
		github.searches.push({ match: 'mentions:@me', items: [issue(398, 'Migrar cola')] });
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect(inbox.notificationsAvailable).toBe(false);
		expect(inbox.view.entries).toHaveLength(1);
	});

	it('a watched repo brings what its noise level asks for, except your own activity', async () => {
		unwrap(await nexus.inbox.follows.follow.execute('acme/infra', 'releases'));
		unwrap(await nexus.inbox.follows.follow.execute('acme/web', 'prs'));
		github.releases.set('acme/infra', [
			{ tagName: 'v2.14.0', name: 'v2.14.0 · nodos GKE 1.31', publishedAt: '2026-12-10T09:00:00Z' },
			{ tagName: 'v2.0.0', name: 'vieja', publishedAt: '2026-10-01T09:00:00Z' }
		]);
		github.searches.push(
			{ match: 'repo:acme/web is:pr is:merged', items: [pr(432, 'Índice compuesto', { repository: 'acme/web', author: 'cperez', state: 'MERGED' })] },
			{ match: 'repo:acme/web is:pr created', items: [pr(1243, 'Migrar a Vite 6', { repository: 'acme/web', author: 'asantos' }), pr(1244, 'Mía', { repository: 'acme/web' })] },
			{ match: 'repo:acme/web is:issue', items: [issue(5, 'No debería salir', { repository: 'acme/web' })] }
		);
		const inbox = unwrap(await nexus.inbox.refresh.execute());
		expect(rows(inbox.view.entries).sort()).toEqual(['following acme/infra@v2.14.0 repo_release', 'following acme/web#1243 repo_pr_opened', 'following acme/web#432 repo_pr_merged']);
		expect(unwrap(await nexus.inbox.follows.list.execute())).toEqual([
			{ repository: 'acme/infra', level: 'releases' },
			{ repository: 'acme/web', level: 'prs' }
		]);
		unwrap(await nexus.inbox.follows.follow.execute('acme/web', null));
		expect(unwrap(await nexus.inbox.follows.list.execute())).toHaveLength(1);
		expect(unwrapErr(await nexus.inbox.follows.follow.execute('no-es-un-repo', 'all')).kind).toBe('ValidationError');
	});
});

describe('Saved searches', () => {
	it('are saved with a name, edited, run with their total and removed', async () => {
		github.searches.push({ match: 'label:bug no:assignee', items: [issue(7, 'Bug sin dueño'), issue(8, 'Otro')] });
		const saved = unwrap(await nexus.inbox.searches.save.execute(null, ' Bugs sin asignar ', 'is:issue   is:open label:bug no:assignee'));
		expect(saved).toEqual({ id: saved.id, name: 'Bugs sin asignar', query: 'is:issue is:open label:bug no:assignee' });
		const run = unwrap(await nexus.inbox.searches.run.execute(saved.query));
		expect([run.total, run.items.map((i) => i.key)]).toEqual([2, ['acme/api#7', 'acme/api#8']]);
		unwrap(await nexus.inbox.searches.save.execute(saved.id, 'Bugs', saved.query));
		expect(unwrap(await nexus.inbox.searches.list.execute()).map((s) => s.name)).toEqual(['Bugs']);
		expect(unwrapErr(await nexus.inbox.searches.save.execute(null, '', 'is:pr')).kind).toBe('ValidationError');
		expect(unwrapErr(await nexus.inbox.searches.save.execute('nope', 'X', 'is:pr')).kind).toBe('NotFoundError');
		unwrap(await nexus.inbox.searches.remove.execute(saved.id));
		expect(unwrap(await nexus.inbox.searches.list.execute())).toEqual([]);
	});
});

describe('Your PRs: the issue they close and what is asked of you', () => {
	it('each PR brings the issues it closes, so you can work on their task', async () => {
		github.searches.push({ match: 'author:@me', items: [pr(427, 'Cola con reintentos', { reviewDecision: 'CHANGES_REQUESTED', linkedIssues: [{ repository: 'acme/api', number: 412, title: 'Reintentos en webhooks' }] })] });
		const [entry] = unwrap(await nexus.inbox.refresh.execute()).view.entries;
		expect(entry!.item.pullRequest!.linkedIssues).toEqual([{ key: 'acme/api#412', title: 'Reintentos en webhooks', url: 'https://github.com/acme/api/issues/412' }]);
	});

	it('a PR conversation includes its reviews and code comments, in order', async () => {
		github.searches.push({
			match: 'author:@me',
			items: [
				pr(427, 'Cola con reintentos', {
					thread: [{ author: 'cperez', createdAt: '2026-12-10T08:00:00Z', bodyHtml: '<p>¿Y los tests?</p>' }],
					reviews: [
						{ author: 'jlopez', state: 'CHANGES_REQUESTED', createdAt: '2026-12-10T09:00:00Z', bodyHtml: '<p>Faltan los reintentos</p>', body: 'Faltan los reintentos', comments: [{ path: 'src/queue.ts', bodyHtml: '<p>Aquí hace falta backoff</p>' }] },
						{ author: 'asantos', state: 'COMMENTED', createdAt: '2026-12-10T07:00:00Z', bodyHtml: '', comments: [] }
					]
				})
			]
		});
		const conversation = unwrap(await nexus.inbox.conversation.execute('PR_427'))!;
		expect(conversation.comments.map((c) => [c.kind, c.author, c.reviewState, c.path])).toEqual([
			['comment', 'cperez', null, null],
			['review', 'jlopez', 'changes_requested', null],
			['review_comment', 'jlopez', null, 'src/queue.ts']
		]);
	});
});

describe('Commenting from the Inbox', () => {
	it('posts the comment and, if asked, closes the issue', async () => {
		unwrap(await nexus.inbox.comment.execute('I_398', 'issue', 'Lo miro hoy', true));
		expect(github.comments).toEqual([{ subjectId: 'I_398', body: 'Lo miro hoy' }]);
		expect(github.closed).toEqual(['I_398']);
		expect(unwrapErr(await nexus.inbox.comment.execute('I_398', 'issue', '  ', false)).kind).toBe('ValidationError');
	});
});
