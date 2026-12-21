import { beforeEach, describe, expect, it } from 'vitest';
import { CompleteTask } from '#core/application/tasks/complete-task';
import { CreateTask } from '#core/application/tasks/create-task';
import { GetInbox } from '#core/application/tasks/inbox';
import { ScheduleTasks } from '#core/application/planning/plan-day';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { DeleteSavedView, ListSavedViews, SaveView } from '#core/application/settings/saved-views';
import { SqliteSavedViews } from '#infrastructure/settings/sqlite-saved-views';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let inbox: GetInbox;

beforeEach(() => {
	app = testApp();
	inbox = new GetInbox(app.tasks, app.plans, app.timeEntries, app.projectConfigs, app.clock);
});

const create = (title: string) =>
	new CreateTask(app.factory, app.tasks).execute({ title, priority: null, estimateMinutes: null, dueDate: null }).then(unwrap);

describe('Inbox (Bandeja)', () => {
	it('returns open and completed tasks, what is planned today and the time of each task', async () => {
		const a = await create('A');
		const b = await create('B');
		const c = await create('C');
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(c.id.value));
		unwrap(await new ScheduleTasks(app.tasks, app.plans, app.settings, app.clock).execute({ date: null, taskIds: [b.id.value] }));
		const log = new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock);
		unwrap(await log.execute({ taskId: a.id.value, startedAtEpochMs: Date.parse('2026-11-02T10:00:00Z'), endedAtEpochMs: Date.parse('2026-11-02T10:45:00Z'), note: null }));
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: a.id.value, note: null }));
		app.clock.set('2026-11-03T09:15:00Z');

		const view = unwrap(await inbox.execute());
		expect(view.tasks.map((t) => [t.title.value, t.isCompleted])).toEqual([
			['A', false],
			['B', false],
			['C', true]
		]);
		expect([...view.plannedToday]).toEqual([b.id.value]);
		expect(view.trackedMinutes.get(a.id.value)).toBe(60);
		expect(view.trackedMinutes.has(b.id.value)).toBe(false);
		expect(view.projects).toEqual([]);
	});
});

describe('Saved views', () => {
	const setup = () => {
		const port = new SqliteSavedViews(app.db, app.clock);
		return { list: new ListSavedViews(port), save: new SaveView(port, app.ids), remove: new DeleteSavedView(port) };
	};

	it('are saved in order; saving again with the same name updates it', async () => {
		const { list, save } = setup();
		const bugs = unwrap(await save.execute({ name: 'Bugs', layout: 'list', query: 'label=bug' }));
		unwrap(await save.execute({ name: 'Sin estimar', layout: 'table', query: 'unestimated=1' }));
		unwrap(await save.execute({ name: ' bugs ', layout: 'table', query: 'label=bug&group=repo' }));
		const views = unwrap(await list.execute());
		expect(views.map((v) => [v.name, v.layout, v.query])).toEqual([
			['bugs', 'table', 'label=bug&group=repo'],
			['Sin estimar', 'table', 'unestimated=1']
		]);
		expect(views[0]!.id).toBe(bugs.id);
	});

	it.each([
		['without a name', { name: '  ', layout: 'list', query: '' }, 'savedView.name'],
		['with a layout that does not exist', { name: 'X', layout: 'gantt', query: '' }, 'savedView.layout']
	])('rejects a view %s', async (_, input, field) => {
		expect(unwrapErr(await setup().save.execute(input))).toMatchObject({ kind: 'ValidationError', field });
	});

	it('can be deleted; deleting one that does not exist is NotFoundError', async () => {
		const { list, save, remove } = setup();
		const view = unwrap(await save.execute({ name: 'Bugs', layout: 'list', query: '' }));
		unwrap(await remove.execute(view.id));
		expect(unwrap(await list.execute())).toEqual([]);
		expect(unwrapErr(await remove.execute(view.id)).kind).toBe('NotFoundError');
	});
});
