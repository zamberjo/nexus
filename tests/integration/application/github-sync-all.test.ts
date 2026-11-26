import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GetGitHubConnection } from '#core/application/github/github-connection';
import { AddGitHubProject, ListConfiguredProjects } from '#core/application/github/github-projects';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { PushTimeSpent } from '#core/application/github/push-time-spent';
import { SyncAllGitHubProjects } from '#core/application/github/sync-all-github-projects';
import { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { OpenTaskSpec } from '#core/domain/task/task-specifications';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteTimeSyncState } from '#infrastructure/persistence/sqlite/sqlite-time-sync-state';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub } from '../../support/fake-github';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { unwrap } from '../../support/fixtures';

let github: FakeGitHub;
let keychain: InMemoryKeychain;
let app: ReturnType<typeof testApp>;
let syncAll: SyncAllGitHubProjects;
let add: AddGitHubProject;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addProject(personalBoard);
	keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	const timeSync = new SqliteTimeSyncState(app.db);
	add = new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock);
	syncAll = new SyncAllGitHubProjects(
		new GetGitHubConnection(keychain, account),
		new ListConfiguredProjects(app.projectConfigs),
		new SyncGitHubProject(
			new PullGitHubProject(adapter, app.projectConfigs, app.tasks, app.timeEntries, app.factory, timeSync, account, app.clock),
			new PushTimeSpent(adapter, app.projectConfigs, app.tasks, app.timeEntries, timeSync, app.clock)
		)
	);
});

afterEach(() => github.stop());

const mapping = (projectNodeId: string, statusFieldId: string) => ({
	projectNodeId,
	statusFieldId,
	estimateFieldId: null,
	timeSpentFieldId: null,
	timeFieldUnit: 'hours' as const,
	importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] }
});

describe('Sincronizar todos los Projects', () => {
	it('sin cuenta conectada no hace nada ni llama a GitHub', async () => {
		keychain.token = null;
		expect(unwrap(await syncAll.execute())).toEqual({ status: 'disconnected' });
		expect(github.requests).toEqual([]);
	});

	it('sincroniza cada Project; si uno falla, el resto sigue', async () => {
		const sprint = unwrap(await add.execute(mapping('PVT_sprint', 'PVTSSF_status')));
		const personal = unwrap(await add.execute(mapping('PVT_personal', 'PVTSSF_personal_status')));
		github.addItem('PVT_personal', {
			id: 'PVTI_p1',
			content: { type: 'Issue', id: 'I_p1', number: 1, title: 'Personal', repository: 'octo-nexus/notes', assignees: ['octo-nexus'] },
			values: { PVTSSF_personal_status: 'opt_p_todo' }
		});
		// El primer Project ya no existe en GitHub.
		app.db.raw.exec(`UPDATE github_project_configs SET project_node_id = 'PVT_gone' WHERE id = '${sprint.id.value}'`);

		const result = unwrap(await syncAll.execute());
		expect(result.status === 'done' && result.projects.map((p) => [p.configId, p.status])).toEqual([
			[sprint.id.value, 'failed'],
			[personal.id.value, 'synced']
		]);
		expect(result.status === 'done' && result.projects[0]!.status === 'failed' && result.projects[0]!.error.kind).toBe('NotFoundError');
		expect(unwrap(await app.tasks.findMatching(new OpenTaskSpec())).map((t) => t.title.value)).toEqual([
			'Personal'
		]);
	});
});
