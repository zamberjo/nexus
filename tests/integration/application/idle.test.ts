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

/** Cronómetro de «Informe» desde las 09:00; inactivo de 10:00 a 10:30; se vuelve a las 10:30. */
async function idleWhileTiming() {
	const s = await setup();
	unwrap(await s.start.execute({ taskId: 'informe', note: null }));
	s.app.clock.set('2026-11-03T10:30:00Z');
	return s;
}

const IDLE = { fromEpochMs: ms('2026-11-03T10:00:00Z'), toEpochMs: ms('2026-11-03T10:30:00Z') };

describe('Un rato sin actividad con el cronómetro en marcha', () => {
	it('«seguía trabajando» no toca nada: el rato cuenta', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'keep' } }));
		expect(await entriesOf('informe')).toEqual([[ms('2026-11-03T09:00:00Z'), null]]);
	});

	it('un descanso corta el cronómetro al irse y lo vuelve a arrancar al volver', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'break' } }));
		expect(await entriesOf('informe')).toEqual([
			[ms('2026-11-03T09:00:00Z'), ms('2026-11-03T10:00:00Z')],
			[ms('2026-11-03T10:30:00Z'), null]
		]);
	});

	it('dedicarlo a otra tarea lo imputa a esa tarea y el cronómetro sigue con la suya', async () => {
		const { resolve, entriesOf } = await idleWhileTiming();
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'assign', taskId: 'reunion' } }));
		expect(await entriesOf('reunion')).toEqual([[ms('2026-11-03T10:00:00Z'), ms('2026-11-03T10:30:00Z')]]);
		expect(await entriesOf('informe')).toEqual([
			[ms('2026-11-03T09:00:00Z'), ms('2026-11-03T10:00:00Z')],
			[ms('2026-11-03T10:30:00Z'), null]
		]);
	});
});

describe('Un rato sin actividad sin cronómetro', () => {
	it('se puede imputar a una tarea', async () => {
		const { app, resolve, entriesOf } = await setup();
		app.clock.set('2026-11-03T10:30:00Z');
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'assign', taskId: 'reunion' } }));
		expect(await entriesOf('reunion')).toEqual([[ms('2026-11-03T10:00:00Z'), ms('2026-11-03T10:30:00Z')]]);
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
	});

	it('un descanso no hace nada', async () => {
		const { app, resolve, entriesOf } = await setup();
		app.clock.set('2026-11-03T10:30:00Z');
		unwrap(await resolve.execute({ ...IDLE, resolution: { kind: 'break' } }));
		expect(await entriesOf('informe')).toEqual([]);
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
	});
});
