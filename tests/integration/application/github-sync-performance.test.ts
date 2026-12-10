import { beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { unwrap } from '../../support/fixtures';

const ITEMS = 600;
const MINE = 30;

function issue(n: number): FakeProjectItem {
	return {
		id: `PVTI_${n}`,
		content: { type: 'Issue', id: `I_${n}`, number: n, title: `Issue ${n}`, repository: 'acme/api', assignees: n <= MINE ? ['octo-nexus'] : ['otra-persona'] },
		values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 2 }
	};
}

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let sync: ReturnType<typeof githubSync>['sync'];
let configId: string;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	for (let n = 1; n <= ITEMS; n++) github.addItem('PVT_sprint', issue(n));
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
			estimateFieldId: 'PVTF_estimate',
			timeSpentFieldId: 'PVTF_spent',
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] }
		})
	);
	configId = config.id.value;
	sync = githubSync(app, adapter, account).sync;
	return () => github.stop();
});

/**
 * Coste de sincronizar un Project grande (600 items, 30 tuyos). En escritorio
 * cada petición a GitHub tarda del orden de un segundo y cada llamada a la base
 * de datos es un viaje por IPC a Rust: lo que se mide son esos viajes.
 */
describe('Sincronizar un Project grande', () => {
	it('la primera vez importa solo las tuyas', async () => {
		const summary = unwrap(await sync.execute(configId));
		expect(summary.pull.created).toBe(MINE);
		// Lista ligera de 600 items en páginas de 100 y el detalle solo de las 30 tuyas.
		const details = github.requests.filter((r) => r.operation === 'ItemDetails').flatMap((r) => (r.variables as { ids: string[] }).ids);
		expect(details).toHaveLength(MINE);
		expect(github.requests.filter((r) => r.operation === 'ProjectItems')).toHaveLength(ITEMS / 100);
	});

	it('repetirla sin cambios en GitHub pide poco a GitHub y casi nada a la base de datos', async () => {
		unwrap(await sync.execute(configId));
		const requests = github.requests.length;
		app.db.calls.select = 0;
		app.db.calls.transaction = 0;
		const summary = unwrap(await sync.execute(configId));
		expect(summary.pull).toMatchObject({ created: 0, updated: 0 });
		// Antes: 13 peticiones a GitHub, 706 lecturas y 61 escrituras en la base.
		expect(github.requests.length - requests).toBeLessThanOrEqual(9);
		expect(app.db.calls.select).toBeLessThanOrEqual(25);
		expect(app.db.calls.transaction).toBeLessThanOrEqual(1);
	});
});
