import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import type { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { EditTask } from '#core/application/tasks/edit-task';
import { MoveTaskToColumn } from '#core/application/tasks/move-task-to-column';
import { GitHubIssueId } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let sync: SyncGitHubProject;
let move: MoveTaskToColumn;
let edit: EditTask;
let configId: string;

/** Issue 1 of acme/api, assigned to octo-nexus; `estimate` in hours. */
function issue(status: string, estimate: number | null = null): FakeProjectItem {
	const values: Record<string, string | number> = { PVTSSF_status: status };
	if (estimate !== null) values['PVTF_estimate'] = estimate;
	return {
		id: 'PVTI_1',
		content: { type: 'Issue', id: 'I_1', number: 1, title: 'Issue 1', repository: 'acme/api', assignees: ['octo-nexus'] },
		values
	};
}

async function task(): Promise<Task> {
	const found = unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number: 1, nodeId: 'I_1' }))));
	if (found === null) throw new Error('no task for issue 1');
	return found;
}

const writes = () => github.requests.filter((r) => r.operation === 'SetItemSingleSelect' || r.operation === 'ClearItemField' || (r.operation === 'SetItemNumber' && (r.variables as { field: string }).field === 'PVTF_estimate'));

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	configId = unwrap(
		await new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock).execute({
			projectNodeId: 'PVT_sprint',
			statusFieldId: 'PVTSSF_status',
			estimateFieldId: 'PVTF_estimate',
			timeSpentFieldId: null,
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }
		})
	).id.value;
	sync = githubSync(app, adapter, account).sync;
	move = new MoveTaskToColumn(app.tasks, app.projectConfigs, app.clock);
	edit = new EditTask(app.tasks, app.clock);
	github.addItem('PVT_sprint', issue('opt_todo', 2));
	unwrap(await sync.execute(configId));
});

afterEach(() => github.stop());

describe('Pushing a column and estimate changed in Nexus', () => {
	it('moving the task to another column moves it on GitHub when syncing', async () => {
		unwrap(await move.execute({ taskId: (await task()).id.value, optionId: 'opt_doing' }));
		expect(unwrap(await sync.execute(configId)).fieldsPushed).toBe(1);
		expect(github.itemValue('PVTI_1', 'PVTSSF_status')).toBe('opt_doing');
		expect((await task()).kanbanColumn?.name).toBe('In Progress');
	});

	it('changing the estimate writes it in the Project unit, and clearing it empties the field', async () => {
		unwrap(await edit.execute({ taskId: (await task()).id.value, estimateMinutes: 90 }));
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTF_estimate')).toBe(1.5);

		unwrap(await edit.execute({ taskId: (await task()).id.value, estimateMinutes: null }));
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTF_estimate')).toBeUndefined();
		expect((await task()).estimate).toBeNull();
	});

	it('without local changes, syncing writes nothing', async () => {
		unwrap(await sync.execute(configId));
		unwrap(await sync.execute(configId));
		expect(writes()).toEqual([]);
	});

	it('if it changes on GitHub and not in Nexus, GitHub wins and nothing is pushed', async () => {
		github.updateItem('PVTI_1', () => issue('opt_doing', 3));
		expect(unwrap(await sync.execute(configId))).toMatchObject({ fieldsPushed: 0, pull: { updated: 1 } });
		expect((await task()).kanbanColumn?.name).toBe('In Progress');
		expect((await task()).estimate?.minutes).toBe(180);
		expect(writes()).toEqual([]);
	});

	it('each field is resolved separately; if it changed in both places, GitHub wins', async () => {
		// Column: changes only in Nexus. Estimate: changes in Nexus (30 min) and on GitHub (4 h).
		unwrap(await move.execute({ taskId: (await task()).id.value, optionId: 'opt_doing' }));
		unwrap(await edit.execute({ taskId: (await task()).id.value, estimateMinutes: 30 }));
		github.updateItem('PVTI_1', () => issue('opt_todo', 4));

		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTSSF_status')).toBe('opt_doing');
		expect((await task()).kanbanColumn?.name).toBe('In Progress');
		expect((await task()).estimate?.minutes).toBe(240);
		expect(github.itemValue('PVTI_1', 'PVTF_estimate')).toBe(4);
	});

	it('after pushing a local change, a later change on GitHub comes back to Nexus', async () => {
		unwrap(await move.execute({ taskId: (await task()).id.value, optionId: 'opt_doing' }));
		unwrap(await edit.execute({ taskId: (await task()).id.value, estimateMinutes: 90 }));
		unwrap(await sync.execute(configId));
		github.updateItem('PVTI_1', () => issue('opt_todo', 3));
		unwrap(await sync.execute(configId));
		expect((await task()).kanbanColumn?.name).toBe('Todo');
		expect((await task()).estimate?.minutes).toBe(180);
		expect(writes()).toHaveLength(2);
	});

	it('if GitHub fails during the push, the local change stays pending and is pushed on the next sync', async () => {
		unwrap(await move.execute({ taskId: (await task()).id.value, optionId: 'opt_doing' }));
		github.rateLimitResetEpochSeconds = 1_795_000_000;
		expect(unwrapErr(await sync.execute(configId)).kind).toBe('GitHubRateLimitError');
		github.rateLimitResetEpochSeconds = null;
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTSSF_status')).toBe('opt_doing');
		expect((await task()).kanbanColumn?.name).toBe('In Progress');
	});
});

describe('Moving a task to another column', () => {
	it('to an option that is not a column of its Project is a ValidationError', async () => {
		expect(unwrapErr(await move.execute({ taskId: (await task()).id.value, optionId: 'opt_p1' })).kind).toBe('ValidationError');
	});

	it('a local task has no columns', async () => {
		const local = unwrap(app.factory.create({ title: 'Local', priority: null, estimateMinutes: null, dueDate: null }));
		unwrap(await app.tasks.create(local));
		expect(unwrapErr(await move.execute({ taskId: local.id.value, optionId: 'opt_doing' })).kind).toBe('TaskNotInProjectError');
	});
});
