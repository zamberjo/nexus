import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, eventually, expectTextContent, queryAppDatabase, trayMenu, openSettings } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');

/**
 * «Salir» en la bandeja cierra la app y, con la preferencia por defecto, para
 * el cronómetro: el bloque queda cerrado en la base de datos del disco. La
 * sesión de WebDriver muere con la app, así que se comprueba en el SQLite.
 */
describe('Salir desde la bandeja', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('la preferencia viene activada y habla de salir', async () => {
		await openSettings('preferencias');
		await expect(byTestId('pref-stop-on-close')).toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('«Salir» para el cronómetro en marcha y cierra la app', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');
		expect(running()).toHaveLength(1);
		await trayMenu('quit');
		await eventually(() => running().length === 0, 'the running time entry was not stopped when quitting');
		expect(queryAppDatabase('SELECT ended_at FROM time_entries')).toHaveLength(1);
	});
});
