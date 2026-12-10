import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, textsOf, openTimeLog } from '../support';

/**
 * Imputar tiempo desde el detalle de una tarea (aquí a pantalla completa)
 * diciendo solo cuánto: hoy el bloque termina ahora; otro día va detrás de lo
 * ya imputado ese día, o a las 09:00.
 */
describe('Imputar tiempo desde el detalle', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Revisar contrato');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
	});

	it('sin duración no se puede imputar', async () => {
		await openTimeLog();
		await expect(byTestId('quick-log-add')).toBeDisabled();
	});

	it('hoy, «30m» e Imputar guarda un bloque que termina ahora', async () => {
		await browser.$('[data-testid="quick-log-preset"][data-minutes="30"]').click();
		await expect(byTestId('quick-log-duration')).toHaveValue('30m');
		await expect(byTestId('quick-log-preview')).toBeDisplayed();
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('30m');
		expect(await textsOf('entry-duration')).toEqual(['30m']);
		await expect(byTestId('quick-log-duration')).toHaveValue('');
	});

	it('en un día anterior, el primer bloque empieza a las 09:00 y el siguiente va detrás', async () => {
		await byTestId('quick-log-date-prev').click();
		await expect(byTestId('quick-log-date-toggle')).toHaveText('Ayer');
		await byTestId('quick-log-duration').setValue('1h30');
		await expect(byTestId('quick-log-preview')).toHaveText('09:00 – 10:30');
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h');

		await byTestId('quick-log-duration').setValue('45');
		await expect(byTestId('quick-log-preview')).toHaveText('10:30 – 11:15');
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h 45m');
		expect((await textsOf('entry-range')).filter((r) => r.startsWith('Ayer'))).toEqual(['Ayer 10:30 – 11:15', 'Ayer 09:00 – 10:30']);
	});

	it('una duración que no se entiende no imputa nada', async () => {
		await byTestId('quick-log-duration').setValue('un rato');
		await expect(byTestId('quick-log-add')).toBeDisabled();
		await expect(byTestId('quick-log-preview')).not.toBeExisting();
	});
});
