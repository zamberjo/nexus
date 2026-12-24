import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CompleteTask } from '#core/application/tasks/complete-task';
import { CreateTask } from '#core/application/tasks/create-task';
import { ChangeDailyCapacity, ScheduleTasks, UnscheduleTask } from '#core/application/planning/plan-day';
import { GetPlanRange, MovePlannedTask, type PlanRange } from '#core/application/planning/plan-range';
import { ListSprints } from '#core/application/planning/sprints';
import { AddGitHubProject } from '#core/application/github/github-projects';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { SqliteProjectIterations } from '#infrastructure/settings/sqlite-project-iterations';
import { FakeGitHub, type FakeProject } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { githubSync } from '../../support/github-sync';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let schedule: ScheduleTasks;
let move: MovePlannedTask;
let range: GetPlanRange;

const MONDAY = '2026-11-02';
const TUESDAY = '2026-11-03';
const SUNDAY = '2026-11-08';

const newTask = async (title: string, estimateMinutes: number | null = 60) =>
	unwrap(await new CreateTask(app.factory, app.tasks).execute({ title, priority: null, estimateMinutes, dueDate: null })).id.value;
const planned = (r: PlanRange) => Object.fromEntries(r.days.filter((d) => d.tasks.length > 0).map((d) => [d.date.iso, d.tasks.map((t) => t.title.value)]));
const unplanned = (r: PlanRange) => r.unplanned.map((t) => t.title.value);
const week = async () => unwrap(await range.execute(MONDAY, SUNDAY));

beforeEach(() => {
	app = testApp();
	schedule = new ScheduleTasks(app.tasks, app.plans, app.settings, app.clock);
	const unschedule = new UnscheduleTask(app.plans, app.settings, app.clock);
	move = new MovePlannedTask(app.plans, schedule, unschedule);
	range = new GetPlanRange(app.tasks, app.plans, app.settings, app.fixedBlocks, app.clock);
});

describe('The plan of a week', () => {
	it('has every day with its tasks and capacity, and the open tasks that have no day in it', async () => {
		const [a, b, outside, done] = [await newTask('A', 120), await newTask('B', null), await newTask('Next week'), await newTask('Done')];
		await newTask('Loose');
		unwrap(await schedule.execute({ date: MONDAY, taskIds: [b!, a!] }));
		unwrap(await schedule.execute({ date: TUESDAY, taskIds: [done!] }));
		unwrap(await schedule.execute({ date: '2026-11-09', taskIds: [outside!] }));
		unwrap(await new ChangeDailyCapacity(app.plans, app.settings, app.clock).execute({ date: MONDAY, minutes: 60 }));
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(done!));

		const result = await week();
		expect(result.days.map((d) => d.date.iso.slice(8))).toEqual(['02', '03', '04', '05', '06', '07', '08']);
		expect(planned(result)).toEqual({ [MONDAY]: ['B', 'A'], [TUESDAY]: ['Done'] });
		expect(result.days[0]!.usage).toMatchObject({ isOverloaded: true, unestimatedCount: 1 });
		expect(result.days[2]!.usage.capacity.minutes).toBe(360);
		expect(unplanned(result)).toEqual(['Next week', 'Loose']);
	});

	it('reads the whole range at once, however many days it has', async () => {
		for (const day of [2, 3, 4, 5, 6]) unwrap(await schedule.execute({ date: `2026-11-0${day}`, taskIds: [await newTask(`T${day}`)] }));
		app.db.calls.select = 0;
		await week();
		const oneWeek = app.db.calls.select;
		app.db.calls.select = 0;
		unwrap(await range.execute(MONDAY, '2026-12-20'));
		expect(app.db.calls.select).toBe(oneWeek);
	});

	it('rejects a range that is backwards, too long or not made of dates', async () => {
		for (const [from, to] of [[SUNDAY, MONDAY], [MONDAY, '2027-03-01'], ['monday', SUNDAY]] as const) expect(unwrapErr(await range.execute(from, to)).kind).toBe('ValidationError');
	});
});

describe('Moving a planned task to another day', () => {
	it('takes it out of its day and puts it at the end of the other', async () => {
		const [a, b] = [await newTask('A'), await newTask('B')];
		unwrap(await schedule.execute({ date: MONDAY, taskIds: [a!] }));
		unwrap(await schedule.execute({ date: TUESDAY, taskIds: [b!] }));
		unwrap(await move.execute({ taskId: a!, from: MONDAY, to: TUESDAY }));
		expect(planned(await week())).toEqual({ [TUESDAY]: ['B', 'A'] });
	});

	it('if it was already planned there, it ends up only once', async () => {
		const a = await newTask('A');
		for (const date of [MONDAY, TUESDAY]) unwrap(await schedule.execute({ date, taskIds: [a] }));
		unwrap(await move.execute({ taskId: a, from: MONDAY, to: TUESDAY }));
		expect(planned(await week())).toEqual({ [TUESDAY]: ['A'] });
	});

	it('to the same day changes nothing, and an unknown day or task fails', async () => {
		const a = await newTask('A');
		unwrap(await schedule.execute({ date: MONDAY, taskIds: [a] }));
		unwrap(await move.execute({ taskId: a, from: MONDAY, to: MONDAY }));
		expect(planned(await week())).toEqual({ [MONDAY]: ['A'] });
		expect(unwrapErr(await move.execute({ taskId: a, from: MONDAY, to: 'x' })).kind).toBe('ValidationError');
		expect(unwrapErr(await move.execute({ taskId: 'ghost', from: MONDAY, to: TUESDAY })).kind).toBe('NotFoundError');
	});
});

describe('Sprints of the followed Projects', () => {
	let github: FakeGitHub;
	beforeEach(async () => {
		github = await FakeGitHub.start();
	});
	afterEach(() => github.stop());

	const withSprints: FakeProject = {
		...sprintBoard,
		fields: sprintBoard.fields.map((f) =>
			f.dataType === 'ITERATION'
				? {
						...f,
						configuration: {
							iterations: [{ title: 'Sprint 13', startDate: '2026-11-16', duration: 14 }, { title: 'Sprint 12', startDate: '2026-11-02', duration: 14 }],
							completedIterations: [{ title: 'Sprint 11', startDate: '2026-10-19', duration: 14 }]
						}
					}
				: f
		)
	};

	it('each pull stores them, oldest first, and those of a Project no longer followed are left out', async () => {
		github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
		github.addProject(withSprints);
		const keychain = new InMemoryKeychain();
		keychain.token = 'ghp_valid';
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
				importFilter: { onlyAssignedToMe: false, excludedColumnOptionIds: [] }
			})
		);
		const iterations = new SqliteProjectIterations(app.db, app.clock);
		const sprints = new ListSprints(app.projectConfigs, iterations);
		expect(unwrap(await sprints.execute())).toEqual([]);
		unwrap(await githubSync(app, adapter, account).pull.execute(config.id.value));
		unwrap(await iterations.replace('forgotten', [{ fieldName: 'Sprint', title: 'Old', startDate: '2026-01-05', days: 7 }]));
		expect(unwrap(await sprints.execute())).toEqual([
			{ fieldName: 'Sprint', title: 'Sprint 11', startDate: '2026-10-19', days: 14 },
			{ fieldName: 'Sprint', title: 'Sprint 12', startDate: '2026-11-02', days: 14 },
			{ fieldName: 'Sprint', title: 'Sprint 13', startDate: '2026-11-16', days: 14 }
		]);
	});

	it('an unreadable copy counts as empty', async () => {
		unwrap(await app.db.transaction([{ sql: `INSERT INTO app_settings (key, value, updated_at) VALUES ('github.iterations', '[1, 2]', 0)`, params: [] }]));
		expect(unwrap(await new SqliteProjectIterations(app.db, app.clock).all()).get('0')).toEqual([]);
	});
});
