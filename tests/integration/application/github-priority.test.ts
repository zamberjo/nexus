import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject, ConfigureProjectPriority } from '#core/application/github/github-projects';
import { GitHubIssueId } from '#core/domain/task/github-refs';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import { TaskPriority } from '#core/domain/task/task-priority';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProject, type FakeProjectItem } from '../../support/fake-github';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { at, unwrap } from '../../support/fixtures';

const board: FakeProject = {
	id: 'PVT_p',
	number: 9,
	title: 'Delivery',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'F_status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'todo', name: 'Todo' }] },
		{ id: 'F_prio', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }] },
		{ id: 'F_size', name: 'Size', dataType: 'SINGLE_SELECT', options: [{ id: 's', name: 'S' }] }
	]
};

const issue = (n: number, prio: string | null): FakeProjectItem => ({
	id: `PVTI_${n}`,
	content: { type: 'Issue', id: `I_${n}`, number: n, title: `Issue ${n}`, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: prio === null ? { F_status: 'todo' } : { F_status: 'todo', F_prio: prio }
});

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let sync: ReturnType<typeof githubSync>['sync'];
let configure: ConfigureProjectPriority;
let configId: string;

const taskOf = async (n: number) => unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number: n, nodeId: `I_${n}` }))))!;
const config = async () => unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of(configId))))!;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(board);
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	configId = unwrap(
		await new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock).execute({
			projectNodeId: 'PVT_p',
			statusFieldId: 'F_status',
			estimateFieldId: null,
			timeSpentFieldId: null,
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] }
		})
	).id.value;
	sync = githubSync(app, adapter, account).sync;
	configure = new ConfigureProjectPriority(app.projectConfigs, adapter, app.clock);
});
afterEach(() => github.stop());

describe('Prioridad desde el campo del Project', () => {
	it('al añadir el Project se detecta el campo Priority; P0 es la más prioritaria y P2 la menor', async () => {
		expect((await config()).priority.options.map((o) => [o.name, o.level])).toEqual([
			['P0', 'urgent'],
			['P1', 'high'],
			['P2', 'medium']
		]);
	});

	it('la descarga pone a cada tarea la prioridad de su issue', async () => {
		github.addItem('PVT_p', issue(1, 'p0'));
		github.addItem('PVT_p', issue(2, 'p2'));
		github.addItem('PVT_p', issue(3, null));
		unwrap(await sync.execute(configId));
		expect([(await taskOf(1)).priority.level, (await taskOf(2)).priority.level, (await taskOf(3)).priority.level]).toEqual(['urgent', 'medium', 'none']);
	});

	it('cambiarla en Nexus la sube a GitHub con la opción de ese nivel', async () => {
		github.addItem('PVT_p', issue(1, 'p2'));
		unwrap(await sync.execute(configId));
		const task = await taskOf(1);
		unwrap(await app.tasks.update(task.prioritize(unwrap(TaskPriority.of('high')), at('2026-11-03T10:00:00Z'))));
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'F_prio')).toBe('p1');
		// Y la siguiente sincronización no la cambia.
		unwrap(await sync.execute(configId));
		expect((await taskOf(1)).priority.level).toBe('high');
	});

	it('si la cambian en GitHub, gana GitHub', async () => {
		github.addItem('PVT_p', issue(1, 'p2'));
		unwrap(await sync.execute(configId));
		github.updateItem('PVTI_1', (i) => ({ ...i, values: { ...i.values, F_prio: 'p0' } }));
		unwrap(await sync.execute(configId));
		expect((await taskOf(1)).priority.level).toBe('urgent');
	});

	it('se puede elegir otro campo o ninguno; sin campo, la prioridad es solo de Nexus', async () => {
		unwrap(await configure.execute(configId, 'F_size'));
		expect((await config()).priority.options.map((o) => o.name)).toEqual(['S']);
		unwrap(await configure.execute(configId, null));
		expect((await config()).priority).toEqual({ fieldId: null, options: [] });
		github.addItem('PVT_p', issue(1, 'p0'));
		unwrap(await sync.execute(configId));
		expect((await taskOf(1)).priority.level).toBe('none');
	});

	it('si en GitHub cambian las opciones, la descarga las pone al día', async () => {
		github.setFieldOptions('PVT_p', 'F_prio', [
			{ id: 'p0', name: 'Crítica' },
			{ id: 'p1', name: 'P1' }
		]);
		unwrap(await sync.execute(configId));
		expect((await config()).priority.options.map((o) => o.name)).toEqual(['Crítica', 'P1']);
	});
});
