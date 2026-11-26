import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject, ChangeProjectImportFilter } from '#core/application/github/github-projects';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { GitHubIssueId, GitHubLink } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { SqliteTimeSyncState } from '#infrastructure/persistence/sqlite/sqlite-time-sync-state';
import { FakeGitHub, type FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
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

/** Issue de acme/api en el Sprint board, asignada a octo-nexus y en Todo salvo que se diga otra cosa. */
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
	pull = new PullGitHubProject(adapter, app.projectConfigs, app.tasks, app.timeEntries, app.factory, new SqliteTimeSyncState(app.db), account, app.clock);
});

afterEach(() => github.stop());

describe('Descargar las issues de un Project', () => {
	it('crea una tarea por issue abierta que pasa el filtro, con columna, estimación y vínculo al Project', async () => {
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

	it('se salta borradores, PRs e issues de repositorios que el token no ve', async () => {
		github.addItem('PVT_sprint', { id: 'PVTI_draft', content: { type: 'DraftIssue', title: 'Idea' } });
		github.addItem('PVT_sprint', { id: 'PVTI_pr', content: { type: 'PullRequest', id: 'PR_1' } });
		github.addItem('PVT_sprint', { id: 'PVTI_hidden', content: null });
		github.addItem('PVT_sprint', issue(5));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 1, updated: 0, skipped: 0 });
	});

	it('lee todas las páginas del Project', async () => {
		github.itemsPageSize = 2;
		for (const n of [1, 2, 3, 4, 5]) github.addItem('PVT_sprint', issue(n));
		expect(unwrap(await pull.execute(configId)).created).toBe(5);
		expect(github.requests.filter((r) => r.operation === 'ProjectItems')).toHaveLength(3);
	});

	it('sin "solo asignadas a mí" importa también las de otros', async () => {
		unwrap(await new ChangeProjectImportFilter(app.projectConfigs, app.clock).execute(configId, { onlyAssignedToMe: false, excludedColumnOptionIds: [] }));
		github.addItem('PVT_sprint', issue(2, { assignees: [] }));
		expect(unwrap(await pull.execute(configId)).created).toBe(1);
	});
});

describe('Descargar otra vez', () => {
	it('repetir la descarga sin cambios en GitHub no toca nada', async () => {
		github.addItem('PVT_sprint', issue(1, { estimate: 2 }));
		unwrap(await pull.execute(configId));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 0, skipped: 0 });
	});

	it('refleja título, columna, estimación y cierre de las que siguen pasando el filtro', async () => {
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
		['se mueve a una columna excluida', { status: 'opt_done' }],
		['se asigna a otra persona', { assignees: ['someone-else'] }]
	])('quita la tarea cuando su issue %s', async (_, change) => {
		github.addItem('PVT_sprint', issue(1));
		github.addItem('PVT_sprint', issue(2));
		unwrap(await pull.execute(configId));

		github.updateItem('PVTI_1', () => issue(1, change));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ created: 0, updated: 0, removed: 1 });
		expect(await taskOf(1)).toBeNull();
		expect(await taskOf(2)).not.toBeNull();
		expect(unwrap(await app.tasks.findMatching(new OpenTaskSpec())).map((t) => t.title.value)).toEqual(['Issue 2']);
	});

	it('quita la tarea cuando su item sale del Project', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => ({ id: 'PVTI_1', content: { type: 'DraftIssue', title: 'ya no es issue' } }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ removed: 1 });
		expect(await taskOf(1)).toBeNull();
	});

	it('si la issue vuelve a pasar el filtro, recupera la misma tarea con su tiempo imputado', async () => {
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

	it('no quita la tarea que tiene el cronómetro en marcha', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		const task = (await taskOf(1))!;
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock).execute({ taskId: task.id.value, note: null }));

		github.updateItem('PVTI_1', () => issue(1, { status: 'opt_done' }));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ removed: 0, updated: 1 });
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('Done');
	});

	it('una issue reabierta reabre la tarea', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => issue(1, { state: 'CLOSED' }));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => issue(1));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))!.isCompleted).toBe(false);
	});

	it('una tarea local vinculada a la issue pasa a ser del Project, sin duplicarse', async () => {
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

describe('Errores al descargar', () => {
	it('sin cuenta conectada no llama a GitHub', async () => {
		unwrap(await new SqliteGitHubConnectionStore(app.db, app.clock).clear());
		const before = github.requests.length;
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('GitHubNotConnectedError');
		expect(github.requests.length).toBe(before);
	});

	it('si GitHub falla, no se anota la descarga', async () => {
		await github.stop();
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('NetworkError');
		expect(unwrap(await app.projectConfigs.findAll())[0]!.lastPulledAt).toBeNull();
	});

	it('un Project que no existe es NotFoundError', async () => {
		expect(unwrapErr(await pull.execute('cfg-x')).kind).toBe('NotFoundError');
	});
});
