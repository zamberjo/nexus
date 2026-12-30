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
import { SqliteSyncScope } from '#infrastructure/settings/sqlite-sync-scope';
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
	available = new ListGitHubProjects(adapter, new SqliteSyncScope(app.db, app.clock));
	fields = new GetGitHubProjectFields(adapter);
	add = new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock);
	configured = new ListConfiguredProjects(app.projectConfigs);
	remove = new RemoveGitHubProject(app.projectConfigs, app.clock);
});

afterEach(() => github.stop());

describe('Choosing a Project v2', () => {
	it('lists the open Projects of the user and their organizations, by owner and number', async () => {
		const listing = unwrap(await available.execute());
		expect(listing.projects.map((p) => `${p.ownerLogin}#${p.number} ${p.title} (${p.ownerType})`)).toEqual([
			'acme#7 Sprint board (organization)',
			'octo-nexus#1 Personal (user)'
		]);
		expect(listing.inaccessibleOwners).toEqual([]);
	});

	it('if the token cannot read the Projects of an organization, lists the rest and says which one is missing', async () => {
		github.forbidProjectsOf('acme');
		const listing = unwrap(await available.execute());
		expect(listing.projects.map((p) => p.nodeId)).toEqual(['PVT_personal']);
		expect(listing.inaccessibleOwners).toEqual(['acme']);
	});

	it('same with personal Projects: none being accessible is not an error', async () => {
		github.forbidProjectsOf('acme');
		github.forbidProjectsOf('octo-nexus');
		expect(unwrap(await available.execute())).toEqual({ projects: [], inaccessibleOwners: ['acme', 'octo-nexus'] });
	});

	it('without a connected account it does not call GitHub', async () => {
		keychain.token = null;
		expect(unwrapErr(await available.execute()).kind).toBe('GitHubNotConnectedError');
		expect(github.requests).toEqual([]);
	});

	it('offers only the fields Nexus can use and proposes the mapping by name', async () => {
		const view = unwrap(await fields.execute('PVT_sprint'));
		expect(view.fields.singleSelectFields.map((f) => f.name)).toEqual(['Status', 'Priority']);
		expect(view.fields.numberFields.map((f) => f.name)).toEqual(['Estimate', 'Time Spent']);
		expect(view.suggested).toEqual({ statusFieldId: 'PVTSSF_status', estimateFieldId: 'PVTF_estimate', timeSpentFieldId: 'PVTF_spent' });
		expect(github.requests.at(-1)).toMatchObject({ operation: 'ProjectFields', variables: { id: 'PVT_sprint' } });
	});

	it('without number fields it proposes only the Status', async () => {
		const view = unwrap(await fields.execute('PVT_personal'));
		expect(view.suggested).toEqual({ statusFieldId: 'PVTSSF_personal_status', estimateFieldId: null, timeSpentFieldId: null });
	});

	it('a Project that does not exist is a NotFoundError', async () => {
		expect(unwrapErr(await fields.execute('PVT_missing')).kind).toBe('NotFoundError');
	});
});

describe('Adding a Project with its mapping', () => {
	it('copies the Status options as columns and saves it', async () => {
		const config = unwrap(await add.execute(sprintMapping));
		expect(config.project).toEqual({ nodeId: 'PVT_sprint', ownerLogin: 'acme', ownerType: 'organization', number: 7, title: 'Sprint board' });
		expect(config.columns.map((c) => c.name)).toEqual(['Todo', 'In Progress', 'Done']);
		expect(config.domainEvents).toEqual([]);

		const stored = unwrap(await configured.execute());
		expect(stored.map((c) => c.id.value)).toEqual([config.id.value]);
		expect(stored[0]!.fieldMapping).toEqual({ statusFieldId: 'PVTSSF_status', estimateFieldId: 'PVTF_estimate', timeSpentFieldId: 'PVTF_spent' });
	});

	it('an excluded column that is not an option of the chosen Status is a ValidationError', async () => {
		const filter = { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_p1'] };
		expect(unwrapErr(await add.execute({ ...sprintMapping, importFilter: filter }))).toMatchObject({
			kind: 'ValidationError',
			field: 'importFilter.excludedColumnOptionIds'
		});
	});

	it('the same Project is not added twice', async () => {
		unwrap(await add.execute(sprintMapping));
		expect(unwrapErr(await add.execute(sprintMapping)).kind).toBe('ProjectAlreadyConfiguredError');
	});

	it.each([
		['a Status that is not single-select', { statusFieldId: 'PVTF_estimate' }, 'fieldMapping.statusFieldId'],
		['time in a field that is not a number', { timeSpentFieldId: 'PVTF_title' }, 'fieldMapping.timeSpentFieldId'],
		['the estimate in a field that does not exist', { estimateFieldId: 'PVTF_gone' }, 'fieldMapping.estimateFieldId'],
		['the estimate and time in the same field', { timeSpentFieldId: 'PVTF_estimate' }, 'fieldMapping.timeSpentFieldId']
	] as const)('rejects a mapping with %s and saves nothing', async (_, overrides, field) => {
		expect(unwrapErr(await add.execute({ ...sprintMapping, ...overrides }))).toMatchObject({ kind: 'ValidationError', field });
		expect(unwrap(await configured.execute())).toEqual([]);
	});

	it('if GitHub does not respond, nothing is saved', async () => {
		await github.stop();
		expect(unwrapErr(await add.execute(sprintMapping)).kind).toBe('NetworkError');
		expect(unwrap(await configured.execute())).toEqual([]);
	});
});

describe('Changing the import filter', () => {
	it('is saved and comes back when read', async () => {
		const change = new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock));
		const config = unwrap(await add.execute(sprintMapping));
		unwrap(await change.execute(config.id.value, { onlyAssignedToMe: false, excludedColumnOptionIds: ['opt_todo', 'opt_done'] }));
		expect(unwrap(await configured.execute())[0]!.importFilter).toEqual({
			onlyAssignedToMe: false,
			excludedColumnOptionIds: ['opt_todo', 'opt_done']
		});
	});

	it('for a Project that does not exist is a NotFoundError', async () => {
		const change = new ChangeProjectImportFilter(app.projectConfigs, app.clock, app.tasks, app.timeEntries, new SqliteGitHubConnectionStore(app.db, app.clock));
		expect(unwrapErr(await change.execute('cfg-x', { onlyAssignedToMe: true, excludedColumnOptionIds: [] })).kind).toBe('NotFoundError');
	});
});

describe('Removing a Project', () => {
	it('stops following it; removing it again is a NotFoundError', async () => {
		const config = unwrap(await add.execute(sprintMapping));
		unwrap(await remove.execute(config.id.value));
		expect(unwrap(await configured.execute())).toEqual([]);
		expect(unwrapErr(await remove.execute(config.id.value)).kind).toBe('NotFoundError');
	});
});

describe('Finding a Project by its URL', () => {
	let findByUrl: FindGitHubProjectByUrl;
	beforeEach(() => {
		findByUrl = new FindGitHubProjectByUrl(new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain)));
	});

	it('finds an organization Project that is not in the list, from the URL of a filtered view', async () => {
		github.hideOrganization('acme');
		expect(unwrap(await available.execute()).projects.map((p) => p.nodeId)).toEqual(['PVT_personal']);

		const project = unwrap(await findByUrl.execute('https://github.com/orgs/ACME/projects/7/views/2?filterQuery=assignee%3Aocto+-status%3ADone'));
		expect(project).toMatchObject({ nodeId: 'PVT_sprint', ownerLogin: 'acme', ownerType: 'organization', number: 7 });
		expect(github.requests.at(-1)).toMatchObject({ operation: 'OrganizationProject', variables: { login: 'ACME', number: 7 } });
		expect(unwrap(await add.execute(sprintMapping)).project.number).toBe(7);
	});

	it('finds a personal Project', async () => {
		expect(unwrap(await findByUrl.execute('github.com/users/octo-nexus/projects/1')).nodeId).toBe('PVT_personal');
		expect(github.requests.at(-1)).toMatchObject({ operation: 'UserProject' });
	});

	it.each([
		['a number that does not exist', 'https://github.com/orgs/acme/projects/99'],
		['an organization that does not exist', 'https://github.com/orgs/nobody/projects/1']
	])('with %s it is a NotFoundError', async (_, url) => {
		expect(unwrapErr(await findByUrl.execute(url)).kind).toBe('NotFoundError');
	});

	it('without permission on the organization, the GitHub error comes through as is', async () => {
		github.forbidProjectsOf('acme');
		expect(unwrapErr(await findByUrl.execute('https://github.com/orgs/acme/projects/7'))).toMatchObject({
			kind: 'GitHubApiError',
			message: 'Resource not accessible by personal access token'
		});
	});

	it.each(['', 'https://github.com/acme/repo/issues/7', 'https://gitlab.com/orgs/acme/projects/7', 'https://github.com/orgs/acme/projects/0'])(
		'rejects "%s" without calling GitHub',
		async (url) => {
			expect(unwrapErr(await findByUrl.execute(url)).kind).toBe('ValidationError');
			expect(github.requests).toEqual([]);
		}
	);
});
