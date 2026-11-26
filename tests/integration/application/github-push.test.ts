import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddGitHubProject } from '#core/application/github/github-projects';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { PushTimeSpent } from '#core/application/github/push-time-spent';
import { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { GitHubIssueId } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteTimeSyncState } from '#infrastructure/persistence/sqlite/sqlite-time-sync-state';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub, type FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let sync: SyncGitHubProject;
let logTime: LogManualTime;
let configId: string;

/** Issue de acme/api asignada a octo-nexus en Todo; `spent` es lo que ya tiene Time Spent en GitHub (horas). */
function issue(number: number, spent: number | null = null, status = 'opt_todo'): FakeProjectItem {
	const values: Record<string, string | number> = { PVTSSF_status: status };
	if (spent !== null) values['PVTF_spent'] = spent;
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title: `Issue ${number}`, repository: 'acme/api', assignees: ['octo-nexus'] },
		values
	};
}

async function taskOf(number: number): Promise<Task> {
	const task = unwrap(await app.tasks.findByIssue(unwrap(GitHubIssueId.of({ repository: 'acme/api', number, nodeId: `I_${number}` }))));
	if (task === null) throw new Error(`no task for issue ${number}`);
	return task;
}

/** Imputa `minutes` a la tarea de la issue, terminando en la hora actual del reloj de test. */
async function log(number: number, minutes: number): Promise<void> {
	const end = app.clock.now().epochMs;
	unwrap(await logTime.execute({ taskId: (await taskOf(number)).id.value, startedAtEpochMs: end - minutes * 60_000, endedAtEpochMs: end, note: null }));
}

const pushes = () => github.requests.filter((r) => r.operation === 'SetItemNumber');

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject(sprintBoard);
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	const account = new SqliteGitHubConnectionStore(app.db, app.clock);
	unwrap(await account.save({ login: 'octo-nexus', name: null, connectedAt: app.clock.now() }));
	const timeSync = new SqliteTimeSyncState(app.db);
	configId = unwrap(
		await new AddGitHubProject(adapter, app.projectConfigs, app.ids, app.clock).execute({
			projectNodeId: 'PVT_sprint',
			statusFieldId: 'PVTSSF_status',
			estimateFieldId: null,
			timeSpentFieldId: 'PVTF_spent',
			timeFieldUnit: 'hours',
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_done'] }
		})
	).id.value;
	sync = new SyncGitHubProject(
		new PullGitHubProject(adapter, app.projectConfigs, app.tasks, app.timeEntries, app.factory, timeSync, account, app.clock),
		new PushTimeSpent(adapter, app.projectConfigs, app.tasks, app.timeEntries, timeSync, app.clock)
	);
	logTime = new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock);
});

afterEach(() => github.stop());

describe('Subir el tiempo imputado', () => {
	it('sube la base que ya tenía GitHub más lo imputado en Nexus, redondeado', async () => {
		github.addItem('PVT_sprint', issue(1, 2));
		unwrap(await sync.execute(configId));
		expect(pushes()).toEqual([]);

		await log(1, 28);
		const summary = unwrap(await sync.execute(configId));
		expect(summary.push).toEqual({ pushed: 1, skipped: 0 });
		expect(pushes().at(-1)?.variables).toEqual({ project: 'PVT_sprint', item: 'PVTI_1', field: 'PVTF_spent', value: 2.5 });
		expect(github.itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});

	it('una issue sin tiempo en GitHub parte de cero', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await sync.execute(configId));
		await log(1, 90);
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTF_spent')).toBe(1.5);
	});

	it('repetir sin cambios no vuelve a escribir, ni siquiera tras releer el valor que subió Nexus', async () => {
		github.addItem('PVT_sprint', issue(1, 2));
		unwrap(await sync.execute(configId));
		await log(1, 30);
		unwrap(await sync.execute(configId));
		unwrap(await sync.execute(configId));
		expect(pushes()).toHaveLength(1);
		expect(github.itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});

	it('un cambio menor que el mínimo espera a acumular más', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await sync.execute(configId));
		await log(1, 60);
		unwrap(await sync.execute(configId));

		app.clock.set('2026-11-03T12:00:00Z');
		await log(1, 5);
		unwrap(await sync.execute(configId));
		expect(pushes()).toHaveLength(1);

		app.clock.set('2026-11-03T13:00:00Z');
		await log(1, 10);
		unwrap(await sync.execute(configId));
		expect(github.itemValue('PVTI_1', 'PVTF_spent')).toBe(1.25);
	});

	it('no sube mientras el cronómetro de la tarea está en marcha', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await sync.execute(configId));
		await log(1, 60);
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock).execute({ taskId: (await taskOf(1)).id.value, note: null }));
		expect(unwrap(await sync.execute(configId)).push).toEqual({ pushed: 0, skipped: 1 });
		expect(pushes()).toEqual([]);
	});

	it('si GitHub falla al escribir, no se da por subido y la siguiente sincronización lo reintenta', async () => {
		github.addItem('PVT_sprint', issue(1, 1));
		unwrap(await sync.execute(configId));
		await log(1, 60);
		github.rateLimitResetEpochSeconds = 1_795_000_000;
		expect(unwrapErr(await sync.execute(configId)).kind).toBe('GitHubRateLimitError');

		github.rateLimitResetEpochSeconds = null;
		expect(unwrap(await sync.execute(configId)).push.pushed).toBe(1);
		expect(github.itemValue('PVTI_1', 'PVTF_spent')).toBe(2);
	});

	it('un Project sin campo de tiempo no sube nada', async () => {
		app.db.raw.exec(`UPDATE github_project_configs SET time_spent_field_id = NULL`);
		github.addItem('PVT_sprint', issue(1));
		unwrap(await sync.execute(configId));
		await log(1, 60);
		expect(unwrap(await sync.execute(configId)).push).toEqual({ pushed: 0, skipped: 0 });
		expect(pushes()).toEqual([]);
	});

	it('una tarea quitada del Project no se sube', async () => {
		github.addItem('PVT_sprint', issue(1));
		unwrap(await sync.execute(configId));
		await log(1, 60);
		github.updateItem('PVTI_1', () => issue(1, null, 'opt_done'));
		expect(unwrap(await sync.execute(configId)).push.pushed).toBe(0);
		expect(pushes()).toEqual([]);
	});
});
