import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, expectTextContent } from '../support';

async function rowOf(title: string) {
	for (const row of await allByTestId('task-row')) {
		if (String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim() === title) return row;
	}
	throw new Error(`no row ${title}`);
}

/**
 * Con una tarea abierta en detalle, el cronómetro de la barra superior (y
 * Ctrl+.) arranca esa tarea, no la última que se cronometró.
 */
describe('Cronómetro de la barra superior con una tarea abierta', () => {
	before(async () => {
		await appReady();
		for (const title of ['Informe', 'Revisar contrato']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		// «Informe» queda como la última cronometrada.
		await (await rowOf('Informe')).$('[data-testid="task-timer-start"]').click();
		await expectTextContent('timer-task', 'Informe');
		await byTestId('timer-pause').click();
		await expect(byTestId('timer-resume')).toBeDisplayed();
	});

	it('sin detalle abierto, el botón reanuda la última tarea', async () => {
		await expect(byTestId('timer-resume')).toHaveText('Reanudar');
	});

	it('con el detalle de otra tarea abierto, el botón arranca esa', async () => {
		await (await rowOf('Revisar contrato')).$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
		await expect(byTestId('timer-resume')).toHaveText('Iniciar esta');
		await byTestId('timer-resume').click();
		await expectTextContent('timer-task', 'Revisar contrato');
		await byTestId('timer-pause').click();
		await byTestId('drawer-close').click();
	});

	it('a pantalla completa, Ctrl+. arranca la tarea que se ve', async () => {
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Informe');
		// La última cronometrada fue «Revisar contrato»: Ctrl+. no debe reanudarla.
		await blur();
		await browser.keys([KEY.ctrl, '.']);
		await expectTextContent('timer-task', 'Informe');
	});
});
