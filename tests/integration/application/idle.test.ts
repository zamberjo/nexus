import { describe, expect, it } from 'vitest';
import { ResolveIdlePeriod } from '#core/application/timetracking/idle';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { testApp } from '../../support/app';
import { aTask, at, unwrap } from '../../support/fixtures';

const ms = (iso: string) => at(iso).epochMs;

async function setup() {
	const app = testApp('2026-11-03T09:00:00Z');
	unwrap(await app.tasks.create(aTask({ id: 'informe', title: 'Informe' })));
	unwrap(await app.tasks.create(aTask({ id: 'reunion', title: 'Reunión' })));
	const start = new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs);
	const resolve = new ResolveIdlePeriod(app.timeEntries, start, new LogManualTime(app.tasks, app.timeEntries, app.ids, app.clock));
	const entriesOf = async (taskId: string) =>
		unwrap(await app.timeEntries.findByTask(aTask({ id: taskId }).id)).map((e) => [e.startedAt.epochMs, e.endedAt?.epochMs ?? null]);
	return { app, start, resolve, entriesOf };
}

/** Timer on «Informe» since 09:00; idle from 10:00 to 10:30; back at 10:30. */
async function idleWhileTiming() {
	const s = await setup();
	unwrap(await s.start.execute({ taskId: 'informe', note: null }));
	s.app.clock.set('2026-11-03T10:30:00Z');
	return s;
}

const IDLE = { fromEpochMs: ms('2026-11-03T10:00:00Z'), toEpochMs: ms('2026-11-03T10:30:00Z') };

describe('An idle period with the timer running', () => {
	it('"I was still working" changes nothing: the period counts', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'keep' } }));
		expect(await entriesOf('informe')).toEqual([[ms('2026-11-03T09:00:00Z'), null]]);
	});

	it('a break cuts the timer when you left and starts it again when you come back', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'break' } }));
		expect(await entriesOf('informe')).toEqual([
			[ms('2026-11-03T09:00:00Z'), ms('2026-11-03T10:00:00Z')],
			[ms('2026-11-03T10:30:00Z'), null]
		]);
	});

	it('assigning it to another task logs it there and the timer keeps running on its own task', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'assign', taskId: 'reunion' } }));
		expect(await entriesOf('reunion')).toEqual([[ms('2026-11-03T10:00:00Z'), ms('2026-11-03T10:30:00Z')]]);
		expect(await entriesOf('informe')).toEqual([
			[ms('2026-11-03T09:00:00Z'), ms('2026-11-03T10:00:00Z')],
			[ms('2026-11-03T10:30:00Z'), null]
		]);
	});
});

describe('An idle period with no timer', () => {
	it('can be logged to a task', async () => {
		const { app, resolve, entriesOf } = await setup();
		app.clock.set('2026-11-03T10:30:00Z');
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'assign', taskId: 'reunion' } }));
		expect(await entriesOf('reunion')).toEqual([[ms('2026-11-03T10:00:00Z'), ms('2026-11-03T10:30:00Z')]]);
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
	});

	it('a break does nothing', async () => {
		const { app, resolve, entriesOf } = await setup();
		app.clock.set('2026-11-03T10:30:00Z');
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'break' } }));
		expect(await entriesOf('informe')).toEqual([]);
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
	});
});
