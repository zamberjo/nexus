import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject, ChangeProjectImportFilter } from '#core/application/github/github-projects';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { CompleteTask } from '#core/application/tasks/complete-task';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import { GitHubIssueId, GitHubLink } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProjectItem, type FakePullRequest } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { at, unwrap, unwrapErr } from '../../support/fixtures';
import { OpenTaskSpec } from '#core/domain/task/task-specifications';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { TimeEntry } from '#core/domain/timetracking/time-entry';
import { TimeEntryId } from '#core/domain/timetracking/time-entry-id';
import { TimeRange } from '#core/domain/timetracking/time-range';

let github: FakeGitHub;
let keychain: InMemoryKeychain;
let app: ReturnType<typeof testApp>;
let pull: PullGitHubProject;
let configId: string;

/** Issue of acme/api on the Sprint board, assigned to octo-nexus and in Todo unless stated otherwise. */
function issue(number: number, overrides: Partial<{ assignees: string[]; status: string; estimate: number; state: 'OPEN' | 'CLOSED'; title: string }> = {}): FakeProjectItem {
	const values: Record<string, string | number> = { PVTSSF_status: overrides.status ?? 'opt_todo' };
	if (overrides.estimate !== undefined) values['PVTF_estimate'] = overrides.estimate;
	return {
		id: `PVTI_${number}`,
		content: {
			type: 'Issue',
			id: `I_${number}`,
			number,
			title: overrides.title ?? `Issue ${number}`,
			repository: 'acme/api',
			state: overrides.state ?? 'OPEN',
			assignees: overrides.assignees ?? ['octo-nexus']
		},
		values
	};
}

async function taskOf(number: number): Promise<Task | null> {
	return unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number, nodeId: `I_${number}` }))));
}

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'Octo-Nexus', name: null, connectedAt: app.clock.now() }));
	const config = unwrap(
		await new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock).execute({
			projectNodeId: 'PVT_sprint',
			statusFieldId: 'PVTSSF_status',
			estimateFieldId: 'PVTF_estimate',
			timeSpentFieldId: 'PVTF_spent',
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }
		})
	);
	configId = config.id.value;
	pull = githubSync(app, adapter, account).pull;
});

afterEach(() => github.stop());

describe('Pulling the issues of a Project', () => {
	it('creates a task for each open issue that passes the filter, with column, estimate and link to the Project', async () => {
		github.addItem('PVT_sprint', issue(1, { title: 'Arreglar login', status: 'opt_doing', estimate: 1.5 }));
		github.addItem('PVT_sprint', issue(2, { assignees: ['someone-else'] }));
		github.addItem('PVT_sprint', issue(3, { status: 'opt_done' }));
		github.addItem('PVT_sprint', issue(4, { state: 'CLOSED' }));

		const summary = unwrap(await pull.execute(configId));
		expect(summary).toMatchObject({ created: 1, updated: 0, skipped: 3 });

		const task = (await taskOf(1))!;
		expect(task.title.value).toBe('Arreglar login');
		expect(task.kanbanColumn?.name).toBe('In Progress');
		expect(task.estimate?.minutes).toBe(90);
		expect(task.github).toMatchObject({ projectItemId: 'PVTI_1', projectConfigId: configId });
		expect(task.isCompleted).toBe(false);
		expect(await taskOf(2)).toBeNull();
		expect(await taskOf(3)).toBeNull();
		expect(await taskOf(4)).toBeNull();
		expect(unwrap(await app.projectConfigs.findAll())[0]!.lastPulledAt?.epochMs).toBe(summary.pulledAt.epochMs);
	});

	it('stores the other Project fields (Sprint, Spent…) as text, without column, estimate or priority', async () => {
		const item = issue(1, { estimate: 2 });
		github.addItem('PVT_sprint', { ...item, values: { ...item.values, PVTF_spent: 3.25, PVTIF_sprint: 'Sprint 12', PVTSSF_priority: 'opt_p1' } });
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))!.details.fields).toEqual([
			{ name: 'Time Spent', value: '3.25' },
			{ name: 'Sprint', value: 'Sprint 12' }
		]);
	});

	it('skips drafts, PRs and issues from repositories the token cannot see', async () => {
		github.addItem('PVT_sprint', { id: 'PVTI_draft', content: { type: 'DraftIssue', title: 'Idea' } });
		github.addItem('PVT_sprint', { id: 'PVTI_pr', content: { type: 'PullRequest', id: 'PR_1' } });
		github.addItem('PVT_sprint', { id: 'PVTI_hidden', content: null });
		github.addItem('PVT_sprint', issue(5));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 1, updated: 0, skipped: 0 });
	});

	it('reads every page of the Project', async () => {
		github.itemsPageSize = 2;
		for (const n of [1, 2, 3, 4, 5]) github.addItem('PVT_sprint', issue(n));
		expect(unwrap(await pull.execute(configId)).created).toBe(5);
		expect(github.requests.filter((r) => r.operation === 'ProjectItems')).toHaveLength(3);
	});

	it('if GitHub cuts a page for being too heavy (200 without a body), it asks for it with fewer items', async () => {
		github.emptyResponseAbovePageSize = 30;
		for (let n = 1; n <= 40; n++) github.addItem('PVT_sprint', issue(n));
		expect(unwrap(await pull.execute(configId)).created).toBe(40);
		const sizes = github.requests.filter((r) => r.operation === 'ProjectItems').map((r) => (r.variables as { first: number }).first);
		expect(sizes).toEqual([100, 50, 25, 25]);
	});


	it('if not even the smallest page gets a response, the pull fails without touching anything', async () => {
		github.emptyResponseAbovePageSize = 20;
		github.addItem('PVT_sprint', issue(1));
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('GitHubApiError');
		expect(unwrap(await app.tasks.findMatching(new OpenTaskSpec()))).toHaveLength(0);
	});

	it('without "only assigned to me" it also imports other people\'s issues', async () => {
		unwrap(await new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, { onlyAssignedToMe: false, excludedColumnOptionIds: [] }));
		github.addItem('PVT_sprint', issue(2, { assignees: [] }));
		expect(unwrap(await pull.execute(configId)).created).toBe(1);
	});
});

describe('Pulling again', () => {
	it('repeating the pull without changes on GitHub touches nothing', async () => {
		github.addItem('PVT_sprint', issue(1, { estimate: 2 }));
		unwrap(await pull.execute(configId));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 0, skipped: 0 });
	});

	it('reflects title, column, estimate and closing of the ones that still pass the filter', async () => {
		github.addItem('PVT_sprint', issue(1, { estimate: 2 }));
		unwrap(await pull.execute(configId));

		app.clock.set('2026-11-03T12:00:00Z');
		github.updateItem('PVTI_1', () => issue(1, { title: 'Renombrada', status: 'opt_doing', state: 'CLOSED' }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 1, removed: 0 });

		const task = (await taskOf(1))!;
		expect(task.title.value).toBe('Renombrada');
		expect(task.kanbanColumn?.name).toBe('In Progress');
		expect(task.estimate).toBeNull();
		expect(task.isCompleted).toBe(true);
	});

	it.each([
		['moves to an excluded column', { status: 'opt_done' }],
		['is assigned to someone else', { assignees: ['someone-else'] }]
	])('removes the task when its issue %s', async (_, change) => {
		github.addItem('PVT_sprint', issue(1));
		github.addItem('PVT_sprint', issue(2));
		unwrap(await pull.execute(configId));

		github.updateItem('PVTI_1', () => issue(1, change));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 0, removed: 1 });
		expect(await taskOf(1)).toBeNull();
		expect(await taskOf(2)).not.toBeNull();
		expect(unwrap(await app.tasks.findMatching(new OpenTaskSpec())).map((t) => t.title.value)).toEqual(['Issue 2']);
	});

	it('removes the task when its item leaves the Project', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => ({ id: 'PVTI_1', content: { type: 'DraftIssue', title: 'ya no es issue' } }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ removed: 1 });
		expect(await taskOf(1)).toBeNull();
	});

	it('if the issue passes the filter again, it restores the same task with its logged time', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		const original = (await taskOf(1))!;
		const entry = unwrap(
			TimeEntry.logManual({
				id: unwrap(TimeEntryId.of('te-1')),
				taskId: original.id,
				range: unwrap(TimeRange.between(at('2026-11-03T07:00:00Z'), at('2026-11-03T08:00:00Z'))),
				note: null,
				at: app.clock.now()
			})
		);
		unwrap(await app.timeEntries.create(entry));

		github.updateItem('PVTI_1', () => issue(1, { status: 'opt_done' }));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => issue(1, { status: 'opt_doing', title: 'De vuelta' }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 1, removed: 0 });

		const back = (await taskOf(1))!;
		expect(back.id.equals(original.id)).toBe(true);
		expect(back.title.value).toBe('De vuelta');
		expect(back.kanbanColumn?.name).toBe('In Progress');
		expect(unwrap(await app.timeEntries.findByTask(back.id))).toHaveLength(1);
	});

	it('does not remove the task whose timer is running', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		const task = (await taskOf(1))!;
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: task.id.value, note: null }));

		github.updateItem('PVTI_1', () => issue(1, { status: 'opt_done' }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ removed: 0, updated: 1 });
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('Done');
	});

	it('a reopened issue reopens the task', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => issue(1, { state: 'CLOSED' }));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => issue(1));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))!.isCompleted).toBe(false);
	});

	it('a local task linked to the issue becomes part of the Project, without duplicating', async () => {
		const local = unwrap(app.factory.create({ title: 'Local', priority: null, estimateMinutes: null, dueDate: null }));
		const issueId = unwrap(GitHubIssueId.of({ repository: 'ACME/api', number: 1, nodeId: 'I_1' }));
		unwrap(await app.tasks.create(unwrap(local.linkToIssue(unwrap(GitHubLink.of(issueId, null)), app.clock.now()))));

		github.addItem('PVT_sprint', issue(1, { title: 'Desde GitHub' }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 1 });
		const task = (await taskOf(1))!;
		expect(task.id.equals(local.id)).toBe(true);
		expect(task.github).toMatchObject({ projectItemId: 'PVTI_1', projectConfigId: configId });
		expect(task.kanbanColumn?.name).toBe('Todo');
	});
});

describe('Changing the import filter', () => {
	const changeFilter = (filter: { onlyAssignedToMe: boolean; excludedColumnOptionIds: string[] }) =>
		new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, filter);

	it('excluding a column removes its tasks right away, without waiting for a sync', async () => {
		github.addItem('PVT_sprint', issue(1, { status: 'opt_todo' }));
		github.addItem('PVT_sprint', issue(2, { status: 'opt_doing' }));
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		unwrap(await pull.execute(configId));
		expect(await taskOf(1)).not.toBeNull();

		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_todo'] }));
		expect(await taskOf(1)).toBeNull();
		expect(await taskOf(2)).not.toBeNull();
	});

	it('asking only for the ones assigned to me removes other people\'s', async () => {
		unwrap(await changeFilter({ onlyAssignedToMe: false, excludedColumnOptionIds: [] }));
		github.addItem('PVT_sprint', issue(3, { assignees: ['marta-r'] }));
		unwrap(await pull.execute(configId));
		expect(await taskOf(3)).not.toBeNull();
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		expect(await taskOf(3)).toBeNull();
	});

	it('the task with the running timer is not removed', async () => {
		github.addItem('PVT_sprint', issue(1, { status: 'opt_todo' }));
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		unwrap(await pull.execute(configId));
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: (await taskOf(1))!.id.value, note: null }));
		// Starting the timer moves it to In Progress through the Project workflow; that column is the one excluded.
		expect((await taskOf(1))?.kanbanColumn?.optionId).toBe('opt_doing');
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_doing'] }));
		expect(await taskOf(1)).not.toBeNull();
	});
});

describe('Tasks completed in Nexus', () => {
	const complete = async (number: number) =>
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute((await taskOf(number))!.id.value));

	it('stay completed while the issue stays open: completing does not close the issue', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		await complete(1);
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(true);
	});

	it('are reopened if someone moves the issue to another column on GitHub', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		await complete(1);
		github.updateItem('PVTI_1', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_doing' } }));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(false);
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('In Progress');
	});

	it('a closed issue completes the task, and reopening it on GitHub reopens it', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', (i) => (i.content?.type === 'Issue' ? { ...i, content: { ...i.content, state: 'CLOSED' } } : i));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(true);
		github.updateItem('PVTI_1', (i) => (i.content?.type === 'Issue' ? { ...i, content: { ...i.content, state: 'OPEN' } } : i));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(false);
	});
});

describe('Columns that change on GitHub', () => {
	const options = [
		{ id: 'opt_todo', name: 'Todo' },
		{ id: 'opt_doing', name: 'In Progress' },
		{ id: 'opt_review', name: 'In Review' },
		{ id: 'opt_done', name: 'Done' }
	];

	it('a Status option created after configuring the Project becomes a column and the task moves to it', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', options);
		github.updateItem('PVTI_1', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_review' } }));

		expect(unwrap(await pull.execute(configId)).updated).toBe(1);
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('In Review');
		const config = unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of(configId))));
		expect(config?.columns.map((c) => c.name)).toEqual(['Todo', 'In Progress', 'In Review', 'Done']);
	});

	it('renaming an option on GitHub renames the column in its tasks', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', [{ id: 'opt_todo', name: 'Pendiente' }, ...options.slice(1)]);

		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('Pendiente');
	});

	it('an excluded column that disappears from GitHub leaves the import filter', async () => {
		unwrap(await new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', options.slice(0, 2));

		unwrap(await pull.execute(configId));
		const config = unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of(configId))));
		expect(config?.importFilter.excludedColumnOptionIds).toEqual([]);
		expect(config?.columns.map((c) => c.optionId)).toEqual(['opt_todo', 'opt_doing']);
	});
});

describe('Linked PRs', () => {
	const pr = (number: number, overrides: Partial<FakePullRequest> = {}): FakePullRequest => ({
		id: `PR_${number}`,
		number,
		title: `PR ${number}`,
		repository: 'acme/api',
		state: 'OPEN',
		updatedAt: '2026-11-02T10:00:00Z',
		...overrides
	});
	const withPrs = (number: number, pullRequests: FakePullRequest[]): FakeProjectItem => {
		const base = issue(number);
		return { ...base, content: { ...(base.content as Extract<FakeProjectItem['content'], { type: 'Issue' }>), pullRequests } };
	};
	const prsOf = async (number: number) => (await taskOf(number))!.linkedPullRequests.map((p) => `${p.ref.toString()} ${p.state}`);

	it('brings the PRs that will close the issue, with their state translated', async () => {
		github.addItem(
			'PVT_sprint',
			withPrs(1, [
				pr(10, { isDraft: true }),
				pr(11),
				pr(12, { reviewDecision: 'CHANGES_REQUESTED' }),
				pr(13, { state: 'MERGED', repository: 'acme/web' }),
				pr(14, { state: 'CLOSED' })
			])
		);
		unwrap(await pull.execute(configId));
		expect(await prsOf(1)).toEqual([
			'acme/api#10 draft',
			'acme/api#11 open',
			'acme/api#12 in_review',
			'acme/api#14 closed',
			'acme/web#13 merged'
		]);
		const linked = (await taskOf(1))!.linkedPullRequests[0]!;
		expect(linked.url).toBe('https://github.com/acme/api/pull/10');
	});

	it('updates the state of a newer PR and unlinks the ones that are gone', async () => {
		github.addItem('PVT_sprint', withPrs(1, [pr(10), pr(11)]));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => withPrs(1, [pr(10, { state: 'MERGED', updatedAt: '2026-11-03T10:00:00Z' })]));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 1 });
		expect(await prsOf(1)).toEqual(['acme/api#10 merged']);
	});

	it('without changes in the PRs, repeating the pull does not touch the task', async () => {
		github.addItem('PVT_sprint', withPrs(1, [pr(10)]));
		unwrap(await pull.execute(configId));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 0 });
	});
});

describe('GitHub context', () => {
	function rich(overrides: Partial<{ labels: { name: string; color: string }[]; comments: number; assignees: string[]; checks: FakePullRequest['checks'] }> = {}): FakeProjectItem {
		const base = issue(1, { assignees: overrides.assignees ?? ['octo-nexus', 'marta-r'] });
		return {
			...base,
			content: {
				...(base.content as Extract<FakeProjectItem['content'], { type: 'Issue' }>),
				labels: overrides.labels ?? [{ name: 'bug', color: 'd73a4a' }, { name: 'auth', color: '0E8A16' }],
				comments: overrides.comments ?? 4,
				pullRequests: [
					{
						id: 'PR_31',
						number: 31,
						title: 'fix(auth)',
						repository: 'acme/api',
						state: 'OPEN',
						updatedAt: '2026-11-02T10:00:00Z',
						branch: 'fix/sso-login',
						checks: overrides.checks ?? { state: 'PENDING', passed: 2, total: 4 }
					}
				]
			}
		};
	}

	it('stores labels, assignees, comments, branch and checks', async () => {
		github.addItem('PVT_sprint', rich());
		unwrap(await pull.execute(configId));
		const task = (await taskOf(1))!;
		expect(task.details.labels).toEqual([{ name: 'bug', color: 'd73a4a' }, { name: 'auth', color: '0e8a16' }]);
		expect(task.details.assignees).toEqual(['octo-nexus', 'marta-r']);
		expect(task.details.commentCount).toBe(4);
		expect(task.linkedPullRequests[0]).toMatchObject({ branch: 'fix/sso-login', checks: { state: 'pending', passed: 2, total: 4 } });
	});

	it('reflects changes in labels, comments and checks; without changes it does not touch the task', async () => {
		github.addItem('PVT_sprint', rich());
		unwrap(await pull.execute(configId));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 0 });

		github.updateItem('PVTI_1', () => rich({ labels: [], comments: 5, checks: { state: 'SUCCESS', passed: 4, total: 4 } }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 1 });
		const task = (await taskOf(1))!;
		expect(task.details.labels).toEqual([]);
		expect(task.details.commentCount).toBe(5);
		expect(task.linkedPullRequests[0]?.checks).toEqual({ state: 'success', passed: 4, total: 4 });
	});
});

describe('Pull errors', () => {
	it('without a connected account it does not call GitHub', async () => {
		unwrap(await new SqliteGitHubConnectionStore(app.db, app.clock).clear());
		const before = github.requests.length;
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('GitHubNotConnectedError');
		expect(github.requests.length).toBe(before);
	});

	it('if GitHub fails, the pull is not recorded', async () => {
		await github.stop();
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('NetworkError');
		expect(unwrap(await app.projectConfigs.findAll())[0]!.lastPulledAt).toBeNull();
	});

	it('a Project that does not exist is a NotFoundError', async () => {
		expect(unwrapErr(await pull.execute('cfg-x')).kind).toBe('NotFoundError');
	});
});
