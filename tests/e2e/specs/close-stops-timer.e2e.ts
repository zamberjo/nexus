import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, closeAppWindow, eventually, expectTextContent, queryAppDatabase } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');

/**
 * Cerrar la app con el cronómetro en marcha lo para (preferencia por
 * defecto): el bloque queda cerrado en la base de datos del disco.
 */
describe('Cerrar la app para el cronómetro', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Informe trimestral');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('la preferencia viene activada', async () => {
		await byTestId('nav-settings').click();
		await expect(byTestId('pref-stop-on-close')).toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('al cerrar la ventana, el bloque en marcha se cierra', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Informe trimestral');
		expect(running()).toHaveLength(1);

		await closeAppWindow();
		await eventually(() => running().length === 0, 'the running time entry was not stopped when the app closed');
		expect(queryAppDatabase('SELECT ended_at FROM time_entries')).toHaveLength(1);
	});
});
