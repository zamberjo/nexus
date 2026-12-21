import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import { AssignTask } from '#core/application/tasks/assign-task';
import { CreateTask } from '#core/application/tasks/create-task';
import { GitHubIssueId } from '#core/domain/task/github-refs';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let assign: AssignTask;
let taskId: string;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addItem('PVT_sprint', {
		id: 'PVTI_1',
		content: { type: 'Issue', id: 'I_1', number: 1, title: 'Issue 1', repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: 'opt_todo' }
	});
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	const config = unwrap(
		await new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock).execute({
			projectNodeId: 'PVT_sprint',
			statusFieldId: 'PVTSSF_status',
			estimateFieldId: null,
			timeSpentFieldId: null,
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: false, excludedColumnOptionIds: [] }
		})
	);
	unwrap(await githubSync(app, adapter, account).sync.execute(config.id.value));
	const task = unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number: 1, nodeId: 'I_1' }))))!;
	taskId = task.id.value;
	assign = new AssignTask(app.tasks, adapter, app.clock);
});

afterEach(() => github.stop());

describe('Assigning a task', () => {
	it('adds and removes people on GitHub and on the task', async () => {
		const task = unwrap(await assign.execute({ taskId, logins: ['marta-r', 'jl'] }));
		expect(task.details.assignees).toEqual(['marta-r', 'jl']);
		expect(github.issueAssignees('I_1')).toEqual(['marta-r', 'jl']);
		const ops = github.requests.map((r) => r.operation);
		expect(ops).toContain('AddAssignees');
		expect(ops).toContain('RemoveAssignees');
		expect(unwrap(await app.tasks.findById(task.id))?.details.assignees).toEqual(['marta-r', 'jl']);
	});

	it('without changes it calls no mutation', async () => {
		const before = github.requests.length;
		unwrap(await assign.execute({ taskId, logins: ['octo-nexus'] }));
		expect(github.requests.length).toBe(before);
	});

	it('a user that does not exist on GitHub is an error and the task does not change', async () => {
		expect(unwrapErr(await assign.execute({ taskId, logins: ['ghost'] })).kind).toBe('GitHubApiError');
		const task = unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number: 1, nodeId: 'I_1' }))))!;
		expect(task.details.assignees).toEqual(['octo-nexus']);
	});

	it('a local task cannot be assigned', async () => {
		const local = unwrap(await new CreateTask(app.factory, app.tasks).execute({ title: 'L', priority: null, estimateMinutes: null, dueDate: null }));
		expect(unwrapErr(await assign.execute({ taskId: local.id.value, logins: ['jl'] })).kind).toBe('TaskNotLinkedToIssueError');
	});
});
