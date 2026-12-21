import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, eventually, expectTextContent, queryAppDatabase, trayMenu, openSettings } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');

/**
 * «Salir» in the tray closes the app and, with the default preference, stops
 * the timer: the block ends up closed in the on-disk database. The WebDriver
 * session dies with the app, so the check reads the SQLite file.
 */
describe('Quitting from the tray', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('the preference is on by default and mentions quitting', async () => {
		await openSettings('preferencias');
		await expect(byTestId('pref-stop-on-close')).toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('«Salir» stops the running timer and closes the app', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');
		expect(running()).toHaveLength(1);
		await trayMenu('quit');
		await eventually(() => running().length === 0, 'the running time entry was not stopped when quitting');
		expect(queryAppDatabase('SELECT ended_at FROM time_entries')).toHaveLength(1);
	});
});
