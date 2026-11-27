import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, dragTo, reloadApp, textsOf } from '../support';

const planTitles = () =>
	browser.$$('[data-testid="plan-row"] [data-testid="task-title"]').map(async (e) => String(await e.getProperty('textContent')).trim());

async function selectRows(...titles: string[]): Promise<void> {
	for (const row of await allByTestId('inbox-row')) {
		const title = String(await row.$('[data-testid="inbox-title"]').getProperty('textContent')).trim();
		if (titles.includes(title)) await row.$('[data-testid="row-select"]').click();
	}
}

/**
 * Selección múltiple en la Bandeja con acciones en lote, y reordenar el plan
 * de Hoy arrastrando filas, con el cambio en pantalla al momento.
 */
describe('Acciones en lote y arrastrar', () => {
	before(async () => {
		await appReady();
		for (const title of ['Uno', 'Dos', 'Tres', 'Cuatro']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(4);
	});

	it('seleccionar varias filas muestra la barra de acciones en lote', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
		await selectRows('Uno', 'Dos', 'Tres');
		await expect(byTestId('selection-count')).toHaveText('3 seleccionadas');
	});

	it('«Planificar hoy» las pone en el plan del día', async () => {
		await byTestId('batch-plan').click();
		await expect(byTestId('selection-bar')).not.toBeExisting();
		await expect(byTestId('toast-message')).toHaveText('3 tareas planificadas hoy');
		await byTestId('nav-home').click();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(3);
		expect(await planTitles()).toEqual(['Uno', 'Dos', 'Tres']);
	});

	it('arrastrar una fila del plan sobre otra la reordena, y se guarda', async () => {
		await dragTo('[data-testid="plan-row"]:nth-child(3)', '[data-testid="plan-row"]:nth-child(1)');
		await browser.waitUntil(async () => JSON.stringify(await planTitles()) === JSON.stringify(['Tres', 'Uno', 'Dos']), {
			timeoutMsg: `plan never reordered (${(await planTitles()).join(', ')})`
		});
		await reloadApp();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(3);
		expect(await planTitles()).toEqual(['Tres', 'Uno', 'Dos']);
	});

	it('«Completar» en lote las completa con un solo «Deshacer»', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
		await selectRows('Dos', 'Cuatro');
		await byTestId('batch-complete').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(2);
		await expect(byTestId('toast-message')).toHaveText('2 tareas completadas');
		await byTestId('toast-action').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
		expect(await textsOf('inbox-title')).toContain('Cuatro');
	});

	it('Esc quita la selección', async () => {
		await selectRows('Uno');
		await expect(byTestId('selection-bar')).toBeDisplayed();
		await blur();
		await browser.keys(KEY.escape);
		await expect(byTestId('selection-bar')).not.toBeExisting();
	});
});
