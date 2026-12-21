import { beforeEach, describe, expect, it } from 'vitest';
import { CreateTask } from '#core/application/tasks/create-task';
import { CompleteTask } from '#core/application/tasks/complete-task';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { StopTimer } from '#core/application/timetracking/stop-timer';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import type { Task } from '#core/domain/task/task';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let a: Task;
let b: Task;
let start: StartTimer;
let stop: StopTimer;

beforeEach(async () => {
	app = testApp();
	const create = new CreateTask(app.factory, app.tasks);
	a = unwrap(await create.execute({ title: 'A', priority: null, estimateMinutes: null, dueDate: null }));
	b = unwrap(await create.execute({ title: 'B', priority: null, estimateMinutes: null, dueDate: null }));
	start = new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs);
	stop = new StopTimer(app.timeEntries, app.clock);
});

describe('Single timer', () => {
	it('starting another task timer stops the previous one at the same instant', async () => {
		unwrap(await start.execute({ taskId: a.id.value, note: null }));
		app.clock.set('2026-11-03T09:25:00Z');

		const { started, stopped } = unwrap(await start.execute({ taskId: b.id.value, note: 'review' }));
		expect(stopped?.taskId.value).toBe(a.id.value);
		expect(stopped?.endedAt?.toIso()).toBe('2026-11-03T09:25:00.000Z');
		expect(started.startedAt.toIso()).toBe('2026-11-03T09:25:00.000Z');
		expect(unwrap(await app.timeEntries.findRunning())?.taskId.value).toBe(b.id.value);
	});

	it('starting the one already running is an error and opens no other entry', async () => {
		unwrap(await start.execute({ taskId: a.id.value, note: null }));
		expect(unwrapErr(await start.execute({ taskId: a.id.value, note: null })).kind).toBe('TimerAlreadyRunningError');
		expect(unwrap(await app.timeEntries.findByTask(a.id))).toHaveLength(1);
	});

	it('a completed task cannot be timed', async () => {
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(a.id.value));
		expect(unwrapErr(await start.execute({ taskId: a.id.value, note: null })).kind).toBe('TaskAlreadyCompletedError');
	});

	it('pausing and resuming leaves two auditable entries', async () => {
		unwrap(await start.execute({ taskId: a.id.value, note: null }));
		app.clock.set('2026-11-03T09:30:00Z');
		unwrap(await stop.execute());
		app.clock.set('2026-11-03T11:00:00Z');
		unwrap(await start.execute({ taskId: a.id.value, note: null }));
		app.clock.set('2026-11-03T11:15:00Z');
		unwrap(await stop.execute());

		const entries = unwrap(await app.timeEntries.findByTask(a.id));
		expect(entries.map((e) => e.elapsedMs(app.clock.now()) / 60_000)).toEqual([30, 15]);
	});

	it('stopping with no running timer is NoRunningTimerError', async () => {
		expect(unwrapErr(await stop.execute()).kind).toBe('NoRunningTimerError');
	});
});

describe('Manual time logging', () => {
	const log = () => new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock);

	it('saves a closed block with its note', async () => {
		const entry = unwrap(
			await log().execute({
				taskId: a.id.value,
				startedAtEpochMs: Date.parse('2026-11-02T15:00:00Z'),
				endedAtEpochMs: Date.parse('2026-11-02T17:00:00Z'),
				note: 'pairing'
			})
		);
		expect(entry.source).toBe('manual');
		expect(unwrap(await app.timeEntries.findById(entry.id))?.note).toBe('pairing');
	});

	it('rejects reversed ranges or ranges shorter than a minute', async () => {
		const t = Date.parse('2026-11-02T15:00:00Z');
		expect(unwrapErr(await log().execute({ taskId: a.id.value, startedAtEpochMs: t, endedAtEpochMs: t - 1, note: null })).kind).toBe('ValidationError');
		expect(unwrapErr(await log().execute({ taskId: a.id.value, startedAtEpochMs: t, endedAtEpochMs: t + 30_000, note: null })).kind).toBe('EmptyTimeEntryError');
	});
});
