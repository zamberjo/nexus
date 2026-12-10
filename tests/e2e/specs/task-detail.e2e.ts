import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, byTestId, expectTextContent, fillInput, textsOf, appReady, openTimeLog } from '../support';

/** Añade un bloque desde el formulario del detalle. */
async function addBlock(from: string, to: string, note = ''): Promise<void> {
	await openTimeLog();
	await byTestId('entry-new-start').setValue(from);
	await byTestId('entry-new-end').setValue(to);
	await fillInput('entry-new-note', note);
	await byTestId('entry-new-add').click();
}

/**
 * Detalle de una tarea local: sus bloques de tiempo se añaden, se corrigen y
 * se borran, y el total se recalcula; también se cronometra y se completa.
 */
describe('Detalle de tarea y bloques de tiempo', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Preparar demo');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
	});

	it('muestra la tarea sin tiempo imputado', async () => {
		await expect(byTestId('detail-title')).toHaveText('Preparar demo');
		await expect(byTestId('detail-issue')).toHaveText('tarea local');
		await expect(byTestId('entries-empty')).toBeDisplayed();
		await expect(byTestId('detail-tracked')).toHaveText('0m');
	});

	it('un bloque con el fin antes del inicio se rechaza', async () => {
		await addBlock('10:00', '09:00');
		await expect(byTestId('detail-error')).toBeDisplayed();
		await expect(byTestId('entries-empty')).toBeDisplayed();
	});

	it('añadir bloques suma su duración al total', async () => {
		await addBlock('09:00', '10:30', 'preparación');
		await expect(byTestId('detail-tracked')).toHaveText('1h 30m');
		await addBlock('11:00', '11:15');
		await expect(byTestId('detail-tracked')).toHaveText('1h 45m');
		expect(await textsOf('entry-duration')).toEqual(['15m', '1h 30m']);
		await expect(byTestId('detail-error')).not.toBeExisting();
	});

	it('corregir un bloque cambia su duración y el total', async () => {
		await (await allByTestId('time-entry'))[1]!.$('[data-testid="entry-edit"]').click();
		await byTestId('entry-end').setValue('10');
		await byTestId('entry-save').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h 15m');
		expect(await textsOf('entry-duration')).toEqual(['15m', '1h']);
	});

	it('borrar un bloque lo quita del total', async () => {
		await (await allByTestId('time-entry'))[0]!.$('[data-testid="entry-delete"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(1);
		await expect(byTestId('detail-tracked')).toHaveText('1h');
	});

	it('el cronómetro se arranca desde el detalle y abre un bloque en marcha', async () => {
		await byTestId('detail-timer').click();
		await expect(byTestId('detail-timer')).toHaveAttribute('data-running', 'true');
		await expectTextContent('timer-task', 'Preparar demo');
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		// La lista va por hora de inicio: antes de las 09:00 el bloque fijo de las 09:00 queda delante del cronómetro.
		expect((await textsOf('entry-range')).filter((r) => r.includes('en marcha'))).toHaveLength(1);
		await byTestId('detail-timer').click();
		await expect(byTestId('timer-resume')).toBeDisplayed();
	});

	it('completar la tarea la saca de Pendientes', async () => {
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await byTestId('nav-home').click();
		await expect(byTestId('pending-empty')).toBeDisplayed();
	});
});
