import { beforeEach, describe, expect, it } from 'vitest';
import { CreateTask } from '#core/application/tasks/create-task';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { ResumeTimer } from '#core/application/timetracking/resume-timer';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { StopTimer } from '#core/application/timetracking/stop-timer';
import { AdjustTimeEntry, DeleteTimeEntry, ListTimeEntries } from '#core/application/timetracking/time-blocks';
import type { Task } from '#core/domain/task/task';
import { testApp } from '../../support/app';
import { at, unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let a: Task;
let b: Task;
let start: StartTimer;
let stop: StopTimer;
let log: LogManualTime;
let list: ListTimeEntries;
let adjust: AdjustTimeEntry;
let remove: DeleteTimeEntry;
let resume: ResumeTimer;

const ms = (iso: string) => at(iso).epochMs;

beforeEach(async () => {
	app = testApp();
	const create = new CreateTask(app.factory, app.tasks);
	a = unwrap(await create.execute({ title: 'A', priority: null, estimateMinutes: null, dueDate: null }));
	b = unwrap(await create.execute({ title: 'B', priority: null, estimateMinutes: null, dueDate: null }));
	start = new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs);
	stop = new StopTimer(app.timeEntries, app.clock);
	log = new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock);
	list = new ListTimeEntries(app.tasks, app.timeEntries, app.clock);
	adjust = new AdjustTimeEntry(app.timeEntries, app.clock);
	remove = new DeleteTimeEntry(app.timeEntries, app.clock);
	resume = new ResumeTimer(app.timeEntries, start);
});

async function logA(fromIso: string, toIso: string): Promise<string> {
	return unwrap(await log.execute({ taskId: a.id.value, startedAtEpochMs: ms(fromIso), endedAtEpochMs: ms(toIso), note: null })).id.value;
}

describe('Time blocks of a task', () => {
	it('lists blocks from newest to oldest and adds what the running timer has', async () => {
		await logA('2026-11-03T07:00:00Z', '2026-11-03T07:30:00Z');
		await logA('2026-11-03T08:00:00Z', '2026-11-03T08:15:00Z');
		unwrap(await start.execute({ taskId: a.id.value, note: null }));
		app.clock.set('2026-11-03T09:10:00Z');

		const time = unwrap(await list.execute(a.id.value));
		expect(time.entries.map((e) => e.startedAt.toIso())).toEqual([
			'2026-11-03T09:00:00.000Z',
			'2026-11-03T08:00:00.000Z',
			'2026-11-03T07:00:00.000Z'
		]);
		expect(time.trackedMinutes).toBe(55);
	});

	it('adjusting a block changes its start, end and note', async () => {
		const id = await logA('2026-11-03T07:00:00Z', '2026-11-03T07:30:00Z');
		unwrap(await adjust.execute({ entryId: id, startedAtEpochMs: ms('2026-11-03T06:45:00Z'), endedAtEpochMs: ms('2026-11-03T07:45:00Z'), note: ' revisión ' }));
		const [entry] = unwrap(await list.execute(a.id.value)).entries;
		expect(entry?.range?.durationMs).toBe(60 * 60_000);
		expect(entry?.note).toBe('revisión');
	});

	it.each([
		['with the end before the start', '2026-11-03T08:00:00Z', '2026-11-03T07:00:00Z', 'ValidationError'],
		['shorter than a minute', '2026-11-03T07:00:00Z', '2026-11-03T07:00:30Z', 'EmptyTimeEntryError']
	])('a block cannot be left %s', async (_, from, to, kind) => {
		const id = await logA('2026-11-03T07:00:00Z', '2026-11-03T07:30:00Z');
		expect(unwrapErr(await adjust.execute({ entryId: id, startedAtEpochMs: ms(from), endedAtEpochMs: ms(to), note: null })).kind).toBe(kind);
	});

	it('deleting a block removes it from the total; deleting it again is NotFoundError', async () => {
		const id = await logA('2026-11-03T07:00:00Z', '2026-11-03T07:30:00Z');
		await logA('2026-11-03T08:00:00Z', '2026-11-03T08:15:00Z');
		unwrap(await remove.execute(id));
		expect(unwrap(await list.execute(a.id.value)).trackedMinutes).toBe(15);
		expect(unwrapErr(await remove.execute(id)).kind).toBe('NotFoundError');
	});

	it('the running timer cannot be adjusted or deleted: it has to be stopped first', async () => {
		const { started } = unwrap(await start.execute({ taskId: a.id.value, note: null }));
		expect(unwrapErr(await remove.execute(started.id.value)).kind).toBe('TimeEntryStillRunningError');
		expect(
			unwrapErr(await adjust.execute({ entryId: started.id.value, startedAtEpochMs: ms('2026-11-03T08:00:00Z'), endedAtEpochMs: ms('2026-11-03T08:30:00Z'), note: null })).kind
		).toBe('TimeEntryStillRunningError');
	});
});

describe('Pausing and resuming', () => {
	it('resuming starts a new block on the task of the last finished block', async () => {
		unwrap(await start.execute({ taskId: b.id.value, note: null }));
		app.clock.set('2026-11-03T09:20:00Z');
		unwrap(await stop.execute());
		app.clock.set('2026-11-03T09:40:00Z');

		const { started } = unwrap(await resume.execute());
		expect(started.taskId.equals(b.id)).toBe(true);
		expect(started.startedAt.toIso()).toBe('2026-11-03T09:40:00.000Z');
		expect(unwrap(await list.execute(b.id.value)).entries).toHaveLength(2);
	});

	it('without earlier blocks there is nothing to resume', async () => {
		expect(unwrapErr(await resume.execute()).kind).toBe('NotFoundError');
	});
});
