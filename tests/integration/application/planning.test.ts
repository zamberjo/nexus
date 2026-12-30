import { beforeEach, describe, expect, it } from 'vitest';
import { CreateTask } from '#core/application/tasks/create-task';
import { CompleteTask } from '#core/application/tasks/complete-task';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { ChangeDailyCapacity, ReorderPlannedTask, ScheduleTasks, UnscheduleTask } from '#core/application/planning/plan-day';
import { GetDayView, ProposeAutoSchedule } from '#core/application/planning/day-view';
import type { Task } from '#core/domain/task/task';
import { testApp } from '../../support/app';
import { day, unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let schedule: ScheduleTasks;
let dayView: GetDayView;

const newTask = (title: string, estimateMinutes: number | null, extra: Partial<{ priority: string; dueDate: string }> = {}): Promise<Task> =>
	new CreateTask(app.factory, app.tasks)
		.execute({ title, priority: null, estimateMinutes, dueDate: null, ...extra })
		.then(unwrap);
const titles = (tasks: readonly Task[]) => tasks.map((t) => t.title.value);

beforeEach(() => {
	app = testApp();
	schedule = new ScheduleTasks(app.tasks, app.plans, app.settings, app.clock);
	dayView = new GetDayView(app.tasks, app.plans, app.timeEntries, app.settings, app.fixedBlocks, app.clock);
});

describe('Today view', () => {
	it('a day without a plan shows empty with the default capacity and is not saved', async () => {
		const view = unwrap(await dayView.execute(null));
		expect(view.date.iso).toBe('2026-11-03');
		expect(view.persisted).toBe(false);
		expect(view.usage.capacity.minutes).toBe(360);
		expect(unwrap(await app.plans.findByDate(day('2026-11-03')))).toBeNull();
	});

	it('planning creates the day plan and the bar adds up the estimates', async () => {
		const a = await newTask('A', 120);
		const b = await newTask('B', null);
		unwrap(await schedule.execute({ date: null, taskIds: [a.id.value, b.id.value] }));
		const running = unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: b.id.value, note: null }));

		const view = unwrap(await dayView.execute(null));
		expect(view.persisted).toBe(true);
		expect(titles(view.tasks)).toEqual(['A', 'B']);
		expect(view.usage.planned.minutes).toBe(120);
		expect(view.usage.remaining.minutes).toBe(240);
		expect(view.usage.unestimatedCount).toBe(1);
		expect(view.runningEntry?.id.equals(running.started.id)).toBe(true);
	});

	it('planning a task that does not exist is NotFoundError and does not open the plan', async () => {
		expect(unwrapErr(await schedule.execute({ date: null, taskIds: ['ghost'] })).kind).toBe('NotFoundError');
		expect(unwrap(await app.plans.findByDate(day('2026-11-03')))).toBeNull();
	});

	it('reordering, removing and changing capacity are saved', async () => {
		const [a, b, c] = [await newTask('A', 60), await newTask('B', 60), await newTask('C', 60)];
		unwrap(await schedule.execute({ date: '2026-11-04', taskIds: [a!.id.value, b!.id.value, c!.id.value] }));
		unwrap(await new ReorderPlannedTask(app.plans, app.settings, app.clock).execute({ date: '2026-11-04', taskId: c!.id.value, toIndex: 0 }));
		unwrap(await new UnscheduleTask(app.plans, app.settings, app.clock).execute({ date: '2026-11-04', taskId: a!.id.value }));
		unwrap(await new ChangeDailyCapacity(app.plans, app.settings, app.clock).execute({ date: '2026-11-04', minutes: 90 }));

		const view = unwrap(await dayView.execute('2026-11-04'));
		expect(titles(view.tasks)).toEqual(['C', 'B']);
		expect(view.usage.isOverloaded).toBe(true);
		expect(view.usage.overload.minutes).toBe(30);
	});

	it('counts the time of each planned task that day and in total, including the running timer', async () => {
		const a = await newTask('A', 120);
		const b = await newTask('B', 60);
		unwrap(await schedule.execute({ date: null, taskIds: [a.id.value, b.id.value] }));
		const log = new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock);
		const ms = (iso: string) => Date.parse(iso);
		// Yesterday 30 min plus one that crosses midnight (20 min yesterday, 15 today); today 45 min.
		unwrap(await log.execute({ taskId: a.id.value, startedAtEpochMs: ms('2026-11-02T10:00:00Z'), endedAtEpochMs: ms('2026-11-02T10:30:00Z'), note: null }));
		unwrap(await log.execute({ taskId: a.id.value, startedAtEpochMs: ms('2026-11-02T23:40:00Z'), endedAtEpochMs: ms('2026-11-03T00:15:00Z'), note: null }));
		unwrap(await log.execute({ taskId: a.id.value, startedAtEpochMs: ms('2026-11-03T07:00:00Z'), endedAtEpochMs: ms('2026-11-03T07:45:00Z'), note: null }));
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: b.id.value, note: null }));
		app.clock.set('2026-11-03T09:20:00Z');

		const view = unwrap(await dayView.execute(null));
		expect(view.tracked.get(a.id.value)).toEqual({ day: 60, total: 110 });
		expect(view.tracked.get(b.id.value)).toEqual({ day: 20, total: 20 });
		expect(view.trackedOnDay).toBe(80);
		expect(unwrap(await dayView.execute('2026-11-02')).trackedOnDay).toBe(0);
	});

	it('removing a task that is not in the plan returns the domain error', async () => {
		const a = await newTask('A', 60);
		const error = unwrapErr(await new UnscheduleTask(app.plans, app.settings, app.clock).execute({ date: null, taskId: a.id.value }));
		expect(error.kind).toBe('TaskNotPlannedError');
	});
});

describe('Auto-scheduling', () => {
	it('proposes what fits, with what carried over from yesterday first, and the proposal is accepted as is', async () => {
		const carried = await newTask('Arrastrada', 60);
		const doneYesterday = await newTask('Hecha ayer', 60);
		const big = await newTask('Enorme', 600);
		const urgent = await newTask('Urgente', 120, { priority: 'urgent' });
		const unestimated = await newTask('Sin estimar', null);
		unwrap(await schedule.execute({ date: '2026-11-02', taskIds: [carried.id.value, doneYesterday.id.value] }));
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(doneYesterday.id.value));

		const proposal = unwrap(await new ProposeAutoSchedule(app.tasks, app.plans, app.settings, app.fixedBlocks, app.clock).execute(null));
		const ids = proposal.toSchedule.map((id) => id.value);
		expect(ids).toEqual([carried.id.value, urgent.id.value]);
		expect(proposal.skipped.map((s) => [s.taskId.value, s.reason])).toEqual([
			[big.id.value, 'does_not_fit'],
			[unestimated.id.value, 'no_estimate']
		]);
		expect(proposal.remainingAfter.minutes).toBe(180);

		unwrap(await schedule.execute({ date: null, taskIds: ids }));
		expect(titles(unwrap(await dayView.execute(null)).tasks)).toEqual(['Arrastrada', 'Urgente']);
	});
});
