import { describe, expect, it } from 'vitest';
import { OnAppClose } from '#core/application/timetracking/on-app-close';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { StopTimer } from '#core/application/timetracking/stop-timer';
import { UpdatePreferences } from '#core/application/settings/preferences';
import { SqliteUserPreferences } from '#infrastructure/settings/sqlite-user-preferences';
import { testApp } from '../../support/app';
import { aTask, unwrap } from '../../support/fixtures';

async function setup() {
	const app = testApp();
	const preferences = new SqliteUserPreferences(app.db, app.clock);
	unwrap(await app.tasks.create(aTask({ id: 'informe' })));
	return {
		app,
		updatePreferences: new UpdatePreferences(preferences),
		start: () => new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: 'informe', note: null }),
		onClose: new OnAppClose(preferences, new StopTimer(app.timeEntries, app.clock))
	};
}

describe('Al cerrar la app', () => {
	it('por defecto para el cronómetro en marcha, a la hora de cerrar', async () => {
		const { app, start, onClose } = await setup();
		unwrap(await start());
		app.clock.set('2026-11-03T09:45:00Z');
		expect(unwrap(await onClose.execute())).toEqual({ stoppedTimer: true });
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
		const [entry] = unwrap(await app.timeEntries.findByTask(aTask({ id: 'informe' }).id));
		expect(entry?.range?.durationMs).toBe(45 * 60_000);
	});

	it('con la preferencia desactivada, el cronómetro sigue', async () => {
		const { app, start, onClose, updatePreferences } = await setup();
		unwrap(await updatePreferences.execute({ stopTimerOnClose: false }));
		unwrap(await start());
		expect(unwrap(await onClose.execute())).toEqual({ stoppedTimer: false });
		expect(unwrap(await app.timeEntries.findRunning())).not.toBeNull();
	});

	it('sin cronómetro en marcha no hace nada', async () => {
		const { onClose } = await setup();
		expect(unwrap(await onClose.execute())).toEqual({ stoppedTimer: false });
	});
});
