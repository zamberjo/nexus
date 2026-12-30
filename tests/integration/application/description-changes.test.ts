import { beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import { ListDescriptionChanges, MarkDescriptionSeen } from '#core/application/github/description-edits';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteDescriptionEdits } from '#infrastructure/persistence/sqlite/sqlite-description-edits';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { githubSync } from '../../support/github-sync';
import { unwrap } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let list: ListDescriptionChanges;
let pull: () => Promise<(string | null)[][]>;

const edit = (at: string, by: string) =>
	github.updateItem('PVTI_1', (item) => (item.content?.type === 'Issue' ? { ...item, content: { ...item.content, edited: { at, by } } } : item));
const unread = async () => unwrap(await list.execute()).map((e) => e.editor);

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	github.addItem('PVT_sprint', { id: 'PVTI_1', content: { type: 'Issue', id: 'I_1', number: 1, title: 'Login', repository: 'acme/api', assignees: ['octo-nexus'] }, values: { PVTSSF_status: 'opt_todo' } });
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
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: [] }
		})
	);
	const sync = githubSync(app, adapter, account);
	list = new ListDescriptionChanges(new SqliteDescriptionEdits(app.db));
	pull = async () => unwrap(await sync.pull.execute(config.id.value)).descriptionChanges.map((c) => [c.reference, c.title, c.editor]);
	return () => github.stop();
});

describe('Descriptions changed on GitHub', () => {
	it('an edit made before Nexus saw the issue is not news', async () => {
		edit('2026-11-01T10:00:00Z', 'marta-r');
		expect(await pull()).toEqual([]);
		expect(await unread()).toEqual([]);
	});

	it('one by someone else is told once and stays unread until the task is opened', async () => {
		await pull();
		edit('2026-11-02T10:00:00Z', 'marta-r');
		expect(await pull()).toEqual([['acme/api#1', 'Login', 'marta-r']]);
		expect(await pull()).toEqual([]);
		const [change] = unwrap(await list.execute());
		unwrap(await new MarkDescriptionSeen(new SqliteDescriptionEdits(app.db)).execute(change!.taskId));
		expect(await unread()).toEqual([]);
		edit('2026-11-02T11:00:00Z', 'jlopez');
		expect(await pull()).toEqual([['acme/api#1', 'Login', 'jlopez']]);
	});

	it('your own is not told, and leaves the previous one as read', async () => {
		await pull();
		edit('2026-11-02T10:00:00Z', 'marta-r');
		await pull();
		edit('2026-11-02T10:05:00Z', 'Octo-Nexus');
		expect(await pull()).toEqual([]);
		expect(await unread()).toEqual([]);
	});

	it('a task taken out of Nexus stops counting', async () => {
		await pull();
		edit('2026-11-02T10:00:00Z', 'marta-r');
		await pull();
		github.updateItem('PVTI_1', (item) => (item.content?.type === 'Issue' ? { ...item, content: { ...item.content, assignees: [] } } : item));
		await pull();
		expect(await unread()).toEqual([]);
	});
});
