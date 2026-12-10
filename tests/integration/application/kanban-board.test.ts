import { SqliteProjectItemOrder } from '#infrastructure/persistence/sqlite/sqlite-project-item-order';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import type { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { GetKanbanBoard } from '#core/application/tasks/kanban-board';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProjectItem } from '../../support/fake-github';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let board: GetKanbanBoard;
let sync: SyncGitHubProject;
let add: AddGitHubProject;

function issue(number: number, status: string | null): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title: `Issue ${number}`, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: status === null ? {} : { PVTSSF_status: status }
	};
}

const mapping = (projectNodeId: string, statusFieldId: string) => ({
	projectNodeId,
	statusFieldId,
	estimateFieldId: null,
	timeSpentFieldId: null,
	timeFieldUnit: 'hours' as const,
	importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] }
});

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addProject(personalBoard);
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	add = new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock);
	sync = githubSync(app, adapter, account).sync;
	board = new GetKanbanBoard(app.projectConfigs, app.tasks, new SqliteProjectItemOrder(app.db));
});

afterEach(() => github.stop());

describe('Tablero Kanban', () => {
	it('sin Projects no hay tablero', async () => {
		expect(unwrap(await board.execute(null))).toBeNull();
	});

	it('agrupa las tareas del Project por columna, en el orden de GitHub', async () => {
		const sprint = unwrap(await add.execute(mapping('PVT_sprint', 'PVTSSF_status')));
		github.addItem('PVT_sprint', issue(1, 'opt_doing'));
		github.addItem('PVT_sprint', issue(2, 'opt_todo'));
		github.addItem('PVT_sprint', issue(3, 'opt_doing'));
		github.addItem('PVT_sprint', issue(4, null));
		unwrap(await sync.execute(sprint.id.value));

		const view = unwrap(await board.execute(null))!;
		expect(view.project.id.equals(sprint.id)).toBe(true);
		expect(view.columns.map((c) => [c.column.name, c.tasks.map((t) => t.title.value)])).toEqual([
			['Todo', ['Issue 2']],
			['In Progress', ['Issue 1', 'Issue 3']],
			['Done', []]
		]);
		expect(view.withoutColumn.map((t) => t.title.value)).toEqual(['Issue 4']);
	});

	it('dentro de cada columna ordena como GitHub: por prioridad y, a igual prioridad, por su posición', async () => {
		const sprint = unwrap(await add.execute(mapping('PVT_sprint', 'PVTSSF_status')));
		for (const n of [4, 2, 3, 1]) github.addItem('PVT_sprint', issue(n, 'opt_todo'));
		github.updateItem('PVTI_3', (item) => ({ ...item, values: { ...item.values, PVTSSF_priority: 'opt_p1' } }));
		unwrap(await sync.execute(sprint.id.value));
		const todo = async () => unwrap(await board.execute(null))!.columns[0]!.tasks.map((t) => t.title.value);
		expect(await todo()).toEqual(['Issue 3', 'Issue 4', 'Issue 2', 'Issue 1']);

		// Si en GitHub se reordenan las tarjetas, la siguiente descarga lo trae.
		github.moveItem('PVT_sprint', 'PVTI_1', 0);
		unwrap(await sync.execute(sprint.id.value));
		expect(await todo()).toEqual(['Issue 3', 'Issue 1', 'Issue 4', 'Issue 2']);
	});

	it('se puede pedir el tablero de otro Project; uno que no existe es NotFoundError', async () => {
		unwrap(await add.execute(mapping('PVT_sprint', 'PVTSSF_status')));
		const personal = unwrap(await add.execute(mapping('PVT_personal', 'PVTSSF_personal_status')));
		const view = unwrap(await board.execute(personal.id.value))!;
		expect(view.projects).toHaveLength(2);
		expect(view.columns.map((c) => c.column.name)).toEqual(['Todo', 'Done']);
		expect(unwrapErr(await board.execute('cfg-x')).kind).toBe('NotFoundError');
	});
});
