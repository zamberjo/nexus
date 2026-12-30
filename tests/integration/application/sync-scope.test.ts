import { beforeEach, describe, expect, it } from 'vitest';
import { createNexus, type Nexus } from '#infrastructure/di/container';
import { FakeGitHub, type FakeProjectItem, type FakeSearchItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FixedIdle } from '../../support/fixed-idle';
import { FixedUpdates } from '../../support/fixed-updates';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { RecordingBrowser } from '../../support/recording-browser';
import { at, day, SequentialIds, TestClock, unwrap, unwrapErr } from '../../support/fixtures';

const AT = '2026-11-03T08:00:00Z';
const issue = (n: number, repository: string): FakeProjectItem => ({ id: `PVTI_${n}`, content: { type: 'Issue', id: `I_${n}`, number: n, title: `Issue ${n}`, repository, assignees: ['octo-nexus'] }, values: { PVTSSF_status: 'opt_todo' } });
const review = (n: number, repository: string): FakeSearchItem => ({ type: 'PullRequest', id: `PR_${n}`, number: n, title: `PR ${n}`, repository, author: 'renovate', updatedAt: AT, reviewRequests: [{ login: 'octo-nexus' }] });

let github: FakeGitHub;
let nexus: Nexus;
let configId: string;
const change = async (...entries: string[]) => unwrap(await nexus.github.scope.change.execute(entries));
const inbox = async () => unwrap(await nexus.inbox.get.execute()).view.entries.map((e) => e.item.key).sort();
const tasks = async () => unwrap(await nexus.tasks.inbox.execute()).tasks.map((t) => t.github?.issue.toString()).sort();
const sync = async () => unwrap(await nexus.github.projects.sync.execute(configId)).pull;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addItem('PVT_sprint', issue(1, 'acme/api'));
	github.addItem('PVT_sprint', issue(2, 'OCA/web'));
	github.searches.push({ match: 'review-requested:@me', items: [review(10, 'OCA/web'), review(11, 'octo-nexus/side'), review(12, 'acme/api')] });
	github.notifications.push({ id: '1', reason: 'mention', unread: true, updatedAt: AT, subject: { title: 'x', type: 'Issue', repository: 'octo-nexus/side', number: 7 } });
	const credentials = new InMemoryKeychain();
	nexus = unwrap(
		await createNexus({
			db: NodeSqliteDatabase.inMemory(),
			clock: new TestClock(at('2026-11-03T09:00:00Z'), day('2026-11-03')),
			ids: new SequentialIds(),
			credentials,
			graphql: new FetchGraphQLTransport(github.url, credentials),
			browser: new RecordingBrowser(),
			idle: new FixedIdle(),
			updates: new FixedUpdates()
		})
	);
	unwrap(await nexus.github.connect.execute('ghp_valid'));
	configId = unwrap(
		await nexus.github.projects.add.execute({ projectNodeId: 'PVT_sprint', statusFieldId: 'PVTSSF_status', estimateFieldId: null, timeSpentFieldId: null, timeFieldUnit: 'hours', importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] } })
	).id.value;
	return () => github.stop();
});

describe('Bringing only some organizations and repositories', () => {
	it('the Inbox narrows at once, and the download asks GitHub only for those', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		expect(await inbox()).toContain('octo-nexus/side#11');
		await change('OCA');
		expect(await inbox()).toEqual(['OCA/web#10']);
		const before = github.requests.length;
		unwrap(await nexus.inbox.refresh.execute());
		const queries = github.requests.slice(before).filter((r) => r.operation === 'InboxSearch').map((r) => (r.variables as { query: string }).query);
		expect(queries.length > 0 && queries.every((q) => q.endsWith(' user:OCA'))).toBe(true);
		await change('OCA', 'octo-nexus/side');
		unwrap(await nexus.inbox.refresh.execute());
		// The last one only comes as a notification.
		expect(await inbox()).toEqual(['OCA/web#10', 'octo-nexus/side#11', 'octo-nexus/side#7']);
	});

	it('tasks left out go away with their time kept, and come back when included again', async () => {
		await sync();
		const out = unwrap(await nexus.tasks.inbox.execute()).tasks.find((t) => t.github?.issue.repository.slug === 'acme/api')!;
		unwrap(await nexus.timer.start.execute({ taskId: out.id.value, note: null }));
		unwrap(await nexus.timer.stop.execute());
		await change('OCA');
		expect((await sync()).removed).toBe(1);
		expect(await tasks()).toEqual(['OCA/web#2']);
		await change();
		await sync();
		expect(await tasks()).toEqual(['OCA/web#2', 'acme/api#1']);
		expect(unwrap(await nexus.timer.entries.execute(out.id.value)).entries).toHaveLength(1);
	});

	it('only the Projects of an owner in it are offered', async () => {
		await change('OCA');
		expect(unwrap(await nexus.github.projects.available.execute()).projects).toEqual([]);
		await change('acme/api');
		expect(unwrap(await nexus.github.projects.available.execute()).projects.map((p) => p.ownerLogin)).toEqual(['acme']);
	});

	it('offers the user, their organizations and who has something in the Inbox; an invalid entry stores nothing', async () => {
		unwrap(await nexus.inbox.refresh.execute());
		expect(unwrap(await nexus.github.scope.suggestions.execute())).toEqual(['octo-nexus', 'acme', 'OCA']);
		await change('OCA');
		expect(unwrapErr(await nexus.github.scope.change.execute(['dos palabras'])).kind).toBe('ValidationError');
		expect(unwrap(await nexus.github.scope.get.execute()).entries).toEqual(['OCA']);
	});
});
