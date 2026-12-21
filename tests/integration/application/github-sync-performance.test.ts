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
 * Cost of syncing a large Project (600 items, 30 of them yours). On desktop
 * each GitHub request takes around a second and each database call is an IPC
 * round trip to Rust: those round trips are what is measured.
 */
describe('Syncing a large Project', () => {
	it('the first time it imports only yours', async () => {
		const summary = unwrap(await sync.execute(configId));
		expect(summary.pull.created).toBe(MINE);
		// Light list of 600 items in pages of 100, and details only for your 30.
		const details = github.requests.filter((r) => r.operation === 'ItemDetails').flatMap((r) => (r.variables as { ids: string[] }).ids);
		expect(details).toHaveLength(MINE);
		expect(github.requests.filter((r) => r.operation === 'ProjectItems')).toHaveLength(ITEMS / 100);
	});

	it('repeating it without changes on GitHub asks GitHub for little and the database for almost nothing', async () => {
		unwrap(await sync.execute(configId));
		const requests = github.requests.length;
		app.db.calls.select = 0;
		app.db.calls.transaction = 0;
		const summary = unwrap(await sync.execute(configId));
		expect(summary.pull).toMatchObject({ created: 0, updated: 0 });
		// Before: 13 requests to GitHub, 706 reads and 61 writes to the database.
		expect(github.requests.length - requests).toBeLessThanOrEqual(9);
		expect(app.db.calls.select).toBeLessThanOrEqual(25);
		expect(app.db.calls.transaction).toBeLessThanOrEqual(1);
	});
});
