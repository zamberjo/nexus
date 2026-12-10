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
	pull = githubSync(app, adapter, account).pull;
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

	it('guarda los demás campos del Project (Sprint, Spent…) como texto, sin columna, estimación ni prioridad', async () => {
		const item = issue(1, { estimate: 2 });
		github.addItem('PVT_sprint', { ...item, values: { ...item.values, PVTF_spent: 3.25, PVTIF_sprint: 'Sprint 12', PVTSSF_priority: 'opt_p1' } });
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))!.details.fields).toEqual([
			{ name: 'Time Spent', value: '3.25' },
			{ name: 'Sprint', value: 'Sprint 12' }
		]);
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

	it('si GitHub corta una página por pesada (200 sin cuerpo), la pide con menos items', async () => {
		github.emptyResponseAbovePageSize = 30;
		for (let n = 1; n <= 40; n++) github.addItem('PVT_sprint', issue(n));
		expect(unwrap(await pull.execute(configId)).created).toBe(40);
		const sizes = github.requests.filter((r) => r.operation === 'ProjectItems').map((r) => (r.variables as { first: number }).first);
		expect(sizes).toEqual([100, 50, 25, 25]);
	});


	it('si ni con la página mínima responde, la descarga falla sin tocar nada', async () => {
		github.emptyResponseAbovePageSize = 20;
		github.addItem('PVT_sprint', issue(1));
		expect(unwrapErr(await pull.execute(configId)).kind).toBe('GitHubApiError');
		expect(unwrap(await app.tasks.findMatching(new OpenTaskSpec()))).toHaveLength(0);
	});

	it('sin "solo asignadas a mí" importa también las de otros', async () => {
		unwrap(await new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, { onlyAssignedToMe: false, excludedColumnOptionIds: [] }));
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
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: task.id.value, note: null }));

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

describe('Cambiar el filtro de importación', () => {
	const changeFilter = (filter: { onlyAssignedToMe: boolean; excludedColumnOptionIds: string[] }) =>
		new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, filter);

	it('excluir una columna quita al momento las tareas que estaban en ella, sin esperar a sincronizar', async () => {
		github.addItem('PVT_sprint', issue(1, { status: 'opt_todo' }));
		github.addItem('PVT_sprint', issue(2, { status: 'opt_doing' }));
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		unwrap(await pull.execute(configId));
		expect(await taskOf(1)).not.toBeNull();

		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_todo'] }));
		expect(await taskOf(1)).toBeNull();
		expect(await taskOf(2)).not.toBeNull();
	});

	it('pedir solo las asignadas a mí quita las de otros', async () => {
		unwrap(await changeFilter({ onlyAssignedToMe: false, excludedColumnOptionIds: [] }));
		github.addItem('PVT_sprint', issue(3, { assignees: ['marta-r'] }));
		unwrap(await pull.execute(configId));
		expect(await taskOf(3)).not.toBeNull();
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		expect(await taskOf(3)).toBeNull();
	});

	it('la tarea con el cronómetro en marcha no se quita', async () => {
		github.addItem('PVT_sprint', issue(1, { status: 'opt_todo' }));
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: [] }));
		unwrap(await pull.execute(configId));
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: (await taskOf(1))!.id.value, note: null }));
		// Al arrancar, el flujo del Project la pasa a In Progress: se excluye esa columna.
		expect((await taskOf(1))?.kanbanColumn?.optionId).toBe('opt_doing');
		unwrap(await changeFilter({ onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_doing'] }));
		expect(await taskOf(1)).not.toBeNull();
	});
});

describe('Tareas completadas en Nexus', () => {
	const complete = async (number: number) =>
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute((await taskOf(number))!.id.value));

	it('siguen completadas aunque la issue siga abierta: completar no cierra la issue', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		await complete(1);
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(true);
	});

	it('se reabren si en GitHub alguien mueve la issue de columna', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		await complete(1);
		github.updateItem('PVTI_1', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_doing' } }));
		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.isCompleted).toBe(false);
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('In Progress');
	});

	it('una issue cerrada completa la tarea, y reabrirla en GitHub la reabre', async () => {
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

describe('Columnas que cambian en GitHub', () => {
	const options = [
		{ id: 'opt_todo', name: 'Todo' },
		{ id: 'opt_doing', name: 'In Progress' },
		{ id: 'opt_review', name: 'In Review' },
		{ id: 'opt_done', name: 'Done' }
	];

	it('una opción de Status creada después de configurar el Project se convierte en columna y la tarea se mueve a ella', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', options);
		github.updateItem('PVTI_1', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_review' } }));

		expect(unwrap(await pull.execute(configId)).updated).toBe(1);
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('In Review');
		const config = unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of(configId))));
		expect(config?.columns.map((c) => c.name)).toEqual(['Todo', 'In Progress', 'In Review', 'Done']);
	});

	it('renombrar una opción en GitHub cambia el nombre de la columna en sus tareas', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await pull.execute(configId));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', [{ id: 'opt_todo', name: 'Pendiente' }, ...options.slice(1)]);

		unwrap(await pull.execute(configId));
		expect((await taskOf(1))?.kanbanColumn?.name).toBe('Pendiente');
	});

	it('una columna excluida que desaparece de GitHub sale del filtro de importación', async () => {
		unwrap(await new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock)).execute(configId, { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }));
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', options.slice(0, 2));

		unwrap(await pull.execute(configId));
		const config = unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of(configId))));
		expect(config?.importFilter.excludedColumnOptionIds).toEqual([]);
		expect(config?.columns.map((c) => c.optionId)).toEqual(['opt_todo', 'opt_doing']);
	});
});

describe('PRs vinculadas', () => {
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

	it('trae las PRs que cerrarán la issue, con su estado traducido', async () => {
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

	it('actualiza el estado de una PR más reciente y desvincula las que ya no están', async () => {
		github.addItem('PVT_sprint', withPrs(1, [pr(10), pr(11)]));
		unwrap(await pull.execute(configId));
		github.updateItem('PVTI_1', () => withPrs(1, [pr(10, { state: 'MERGED', updatedAt: '2026-11-03T10:00:00Z' })]));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 1 });
		expect(await prsOf(1)).toEqual(['acme/api#10 merged']);
	});

	it('sin cambios en las PRs, repetir la descarga no toca la tarea', async () => {
		github.addItem('PVT_sprint', withPrs(1, [pr(10)]));
		unwrap(await pull.execute(configId));
		expect(unwrap(await pull.execute(configId))).toMatchObject({ updated: 0 });
	});
});

describe('Contexto de GitHub', () => {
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

	it('guarda labels, asignados, comentarios, rama y checks', async () => {
		github.addItem('PVT_sprint', rich());
		unwrap(await pull.execute(configId));
		const task = (await taskOf(1))!;
		expect(task.details.labels).toEqual([{ name: 'bug', color: 'd73a4a' }, { name: 'auth', color: '0e8a16' }]);
		expect(task.details.assignees).toEqual(['octo-nexus', 'marta-r']);
		expect(task.details.commentCount).toBe(4);
		expect(task.linkedPullRequests[0]).toMatchObject({ branch: 'fix/sso-login', checks: { state: 'pending', passed: 2, total: 4 } });
	});

	it('refleja cambios de labels, comentarios y checks; sin cambios no toca la tarea', async () => {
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
