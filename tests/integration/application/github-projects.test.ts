import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	AddGitHubProject,
	ChangeProjectImportFilter,
	FindGitHubProjectByUrl,
	GetGitHubProjectFields,
	ListConfiguredProjects,
	ListGitHubProjects,
	RemoveGitHubProject,
	type AddGitHubProjectInput
} from '#core/application/github/github-projects';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { FakeGitHub } from '../../support/fake-github';
import { archivedBoard, personalBoard, sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let keychain: InMemoryKeychain;
let app: ReturnType<typeof testApp>;
let available: ListGitHubProjects;
let fields: GetGitHubProjectFields;
let add: AddGitHubProject;
let configured: ListConfiguredProjects;
let remove: RemoveGitHubProject;

const sprintMapping: AddGitHubProjectInput = {
	projectNodeId: 'PVT_sprint',
	statusFieldId: 'PVTSSF_status',
	estimateFieldId: 'PVTF_estimate',
	timeSpentFieldId: 'PVTF_spent',
	timeFieldUnit: 'hours',
	importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }
};

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addProject(personalBoard);
	github.addProject(archivedBoard);
	keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	available = new ListGitHubProjects(adapter);
	fields = new GetGitHubProjectFields(adapter);
	add = new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock);
	configured = new ListConfiguredProjects(app.projectConfigs);
	remove = new RemoveGitHubProject(app.projectConfigs, app.clock);
});

afterEach(() => github.stop());

describe('Elegir un Project v2', () => {
	it('lista los Projects abiertos del usuario y de sus organizaciones, por dueño y número', async () => {
		const listing = unwrap(await available.execute());
		expect(listing.projects.map((p) => `${p.ownerLogin}#${p.number} ${p.title} (${p.ownerType})`)).toEqual([
			'acme#7 Sprint board (organization)',
			'octo-nexus#1 Personal (user)'
		]);
		expect(listing.inaccessibleOwners).toEqual([]);
	});

	it('si el token no puede leer los Projects de una organización, lista el resto y dice cuál falta', async () => {
		github.forbidProjectsOf('acme');
		const listing = unwrap(await available.execute());
		expect(listing.projects.map((p) => p.nodeId)).toEqual(['PVT_personal']);
		expect(listing.inaccessibleOwners).toEqual(['acme']);
	});

	it('lo mismo con los Projects personales: ninguno accesible no es un error', async () => {
		github.forbidProjectsOf('acme');
		github.forbidProjectsOf('octo-nexus');
		expect(unwrap(await available.execute())).toEqual({ projects: [], inaccessibleOwners: ['acme', 'octo-nexus'] });
	});

	it('sin cuenta conectada no llama a GitHub', async () => {
		keychain.token = null;
		expect(unwrapErr(await available.execute()).kind).toBe('GitHubNotConnectedError');
		expect(github.requests).toEqual([]);
	});

	it('ofrece solo los campos que Nexus sabe usar y propone el mapeo por nombre', async () => {
		const view = unwrap(await fields.execute('PVT_sprint'));
		expect(view.fields.singleSelectFields.map((f) => f.name)).toEqual(['Status', 'Priority']);
		expect(view.fields.numberFields.map((f) => f.name)).toEqual(['Estimate', 'Time Spent']);
		expect(view.suggested).toEqual({ statusFieldId: 'PVTSSF_status', estimateFieldId: 'PVTF_estimate', timeSpentFieldId: 'PVTF_spent' });
		expect(github.requests.at(-1)).toMatchObject({ operation: 'ProjectFields', variables: { id: 'PVT_sprint' } });
	});

	it('sin campos numéricos propone solo el Status', async () => {
		const view = unwrap(await fields.execute('PVT_personal'));
		expect(view.suggested).toEqual({ statusFieldId: 'PVTSSF_personal_status', estimateFieldId: null, timeSpentFieldId: null });
	});

	it('un Project que no existe es NotFoundError', async () => {
		expect(unwrapErr(await fields.execute('PVT_missing')).kind).toBe('NotFoundError');
	});
});

describe('Añadir un Project con su mapeo', () => {
	it('copia las opciones de Status como columnas y lo guarda', async () => {
		const config = unwrap(await add.execute(sprintMapping));
		expect(config.project).toEqual({ nodeId: 'PVT_sprint', ownerLogin: 'acme', ownerType: 'organization', number: 7, title: 'Sprint board' });
		expect(config.columns.map((c) => c.name)).toEqual(['Todo', 'In Progress', 'Done']);
		expect(config.domainEvents).toEqual([]);

		const stored = unwrap(await configured.execute());
		expect(stored.map((c) => c.id.value)).toEqual([config.id.value]);
		expect(stored[0]!.fieldMapping).toEqual({ statusFieldId: 'PVTSSF_status', estimateFieldId: 'PVTF_estimate', timeSpentFieldId: 'PVTF_spent' });
	});

	it('una columna excluida que no es opción del Status elegido es ValidationError', async () => {
		const filter = { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_p1'] };
		expect(unwrapErr(await add.execute({ ...sprintMapping, importFilter: filter }))).toMatchObject({
			kind: 'ValidationError',
			field: 'importFilter.excludedColumnOptionIds'
		});
	});

	it('el mismo Project no se añade dos veces', async () => {
		unwrap(await add.execute(sprintMapping));
		expect(unwrapErr(await add.execute(sprintMapping)).kind).toBe('ProjectAlreadyConfiguredError');
	});

	it.each([
		['Status que no es single-select', { statusFieldId: 'PVTF_estimate' }, 'fieldMapping.statusFieldId'],
		['tiempo en un campo que no es numérico', { timeSpentFieldId: 'PVTF_title' }, 'fieldMapping.timeSpentFieldId'],
		['estimación en un campo que no existe', { estimateFieldId: 'PVTF_gone' }, 'fieldMapping.estimateFieldId'],
		['estimación y tiempo en el mismo campo', { timeSpentFieldId: 'PVTF_estimate' }, 'fieldMapping.timeSpentFieldId']
	] as const)('rechaza un mapeo con %s y no guarda nada', async (_, overrides, field) => {
		expect(unwrapErr(await add.execute({ ...sprintMapping, ...overrides }))).toMatchObject({ kind: 'ValidationError', field });
		expect(unwrap(await configured.execute())).toEqual([]);
	});

	it('si GitHub no responde, no guarda nada', async () => {
		await github.stop();
		expect(unwrapErr(await add.execute(sprintMapping)).kind).toBe('NetworkError');
		expect(unwrap(await configured.execute())).toEqual([]);
	});
});

describe('Cambiar el filtro de importación', () => {
	it('se guarda y vuelve al leer', async () => {
		const change = new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock));
		const config = unwrap(await add.execute(sprintMapping));
		unwrap(await change.execute(config.id.value, { onlyAssignedToMe: false, excludedColumnOptionIds: ['opt_todo', 'opt_done'] }));
		expect(unwrap(await configured.execute())[0]!.importFilter).toEqual({
			onlyAssignedToMe: false,
			excludedColumnOptionIds: ['opt_todo', 'opt_done']
		});
	});

	it('de un Project que no existe es NotFoundError', async () => {
		const change = new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock));
		expect(unwrapErr(await change.execute('cfg-x', { onlyAssignedToMe: true, excludedColumnOptionIds: [] })).kind).toBe('NotFoundError');
	});
});

describe('Quitar un Project', () => {
	it('deja de seguirlo; quitarlo otra vez es NotFoundError', async () => {
		const config = unwrap(await add.execute(sprintMapping));
		unwrap(await remove.execute(config.id.value));
		expect(unwrap(await configured.execute())).toEqual([]);
		expect(unwrapErr(await remove.execute(config.id.value)).kind).toBe('NotFoundError');
	});
});

describe('Buscar un Project por su URL', () => {
	let findByUrl: FindGitHubProjectByUrl;
	beforeEach(() => {
		findByUrl = new FindGitHubProjectByUrl(new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain)));
	});

	it('encuentra un Project de organización que no sale en la lista, con la URL de una vista filtrada', async () => {
		github.hideOrganization('acme');
		expect(unwrap(await available.execute()).projects.map((p) => p.nodeId)).toEqual(['PVT_personal']);

		const project = unwrap(await findByUrl.execute('https://github.com/orgs/ACME/projects/7/views/2?filterQuery=assignee%3Aocto+-status%3ADone'));
		expect(project).toMatchObject({ nodeId: 'PVT_sprint', ownerLogin: 'acme', ownerType: 'organization', number: 7 });
		expect(github.requests.at(-1)).toMatchObject({ operation: 'OrganizationProject', variables: { login: 'ACME', number: 7 } });
		expect(unwrap(await add.execute(sprintMapping)).project.number).toBe(7);
	});

	it('encuentra un Project personal', async () => {
		expect(unwrap(await findByUrl.execute('github.com/users/octo-nexus/projects/1')).nodeId).toBe('PVT_personal');
		expect(github.requests.at(-1)).toMatchObject({ operation: 'UserProject' });
	});

	it.each([
		['un número que no existe', 'https://github.com/orgs/acme/projects/99'],
		['una organización que no existe', 'https://github.com/orgs/nobody/projects/1']
	])('con %s es NotFoundError', async (_, url) => {
		expect(unwrapErr(await findByUrl.execute(url)).kind).toBe('NotFoundError');
	});

	it('sin permiso sobre la organización, el error de GitHub llega tal cual', async () => {
		github.forbidProjectsOf('acme');
		expect(unwrapErr(await findByUrl.execute('https://github.com/orgs/acme/projects/7'))).toMatchObject({
			kind: 'GitHubApiError',
			message: 'Resource not accessible by personal access token'
		});
	});

	it.each(['', 'https://github.com/acme/repo/issues/7', 'https://gitlab.com/orgs/acme/projects/7', 'https://github.com/orgs/acme/projects/0'])(
		'rechaza "%s" sin llamar a GitHub',
		async (url) => {
			expect(unwrapErr(await findByUrl.execute(url)).kind).toBe('ValidationError');
			expect(github.requests).toEqual([]);
		}
	);
});
