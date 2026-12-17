import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, openSettings, textsOf } from '../support';

const row = async () => (await allByTestId('task-row'))[0]!;
const presets = (scope: string) => browser.$$(`[data-testid="${scope}-preset"]`).map(async (p) => String(await p.getProperty('textContent')).trim());

/**
 * Estimar sin hacer cuentas: píldoras con las estimaciones de Ajustes, horas y
 * minutos a mano, «Sin estimar», y la tecla e en Hoy para abrir el selector.
 */
describe('Selector de estimación', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Diseñar informe');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('por defecto ofrece 1h, 2h, 4h, 6h y 8h; una píldora estima la tarea', async () => {
		await expect(byTestId('task-estimate')).toHaveText('sin estimar');
		await byTestId('task-estimate').click();
		expect(await presets('task-estimate')).toEqual(['1h', '2h', '4h', '6h', '8h']);
		await browser.$('[data-testid="task-estimate-preset"][data-preset="240"]').click();
		await expect(byTestId('task-estimate-popover')).not.toBeExisting();
		await expect(byTestId('task-estimate')).toHaveText('4h');
		await expect(byTestId('task-estimate')).toHaveAttribute('data-minutes', '240');
	});

	it('horas y minutos a mano para lo que no está en las píldoras', async () => {
		await byTestId('task-estimate').click();
		await expect(browser.$('[data-testid="task-estimate-preset"][data-selected="true"]')).toHaveAttribute('data-preset', '240');
		await byTestId('task-estimate-hours').setValue('2');
		await byTestId('task-estimate-minutes').setValue('15');
		await byTestId('task-estimate-apply').click();
		await expect(byTestId('task-estimate')).toHaveText('2h 15m');
	});

	it('la tecla e abre el selector de la fila seleccionada', async () => {
		await blur();
		await browser.keys('j');
		await expect(await row()).toHaveAttribute('data-selected', 'true');
		await browser.keys('e');
		await expect(byTestId('task-estimate-popover')).toBeDisplayed();
		await browser.keys(KEY.escape);
		await expect(byTestId('task-estimate-popover')).not.toBeExisting();
	});

	it('«Sin estimar» quita la estimación, también desde el detalle', async () => {
		await (await row()).$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-estimate')).toHaveText('2h 15m');
		await byTestId('detail-estimate').click();
		await byTestId('detail-estimate-clear').click();
		await expect(byTestId('detail-estimate')).toHaveText('sin estimar');
		await byTestId('drawer-close').click();
		await expect(byTestId('task-estimate')).toHaveText('sin estimar');
	});

	it('en Ajustes se eligen las píldoras, que se usan en filas y paleta', async () => {
		await openSettings('preferencias');
		await expect(byTestId('estimate-presets')).toHaveValue('1h, 2h, 4h, 6h, 8h');
		await byTestId('estimate-presets').setValue('dos horas');
		await browser.keys(KEY.tab);
		await expect(byTestId('estimate-presets-error')).toHaveText(expect.stringContaining('«dos»'));
		await byTestId('estimate-presets').setValue('3h, 30m, 1h30');
		await browser.keys(KEY.tab);
		await expect(byTestId('estimate-presets-saved')).toBeDisplayed();
		expect(await textsOf('estimate-preset-chip')).toEqual(['30m', '1h 30m', '3h']);

		await byTestId('nav-home').click();
		await byTestId('task-estimate').click();
		expect(await presets('task-estimate')).toEqual(['30m', '1h 30m', '3h']);
		await browser.keys(KEY.escape);

		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('informe');
		await browser.$('[data-testid="palette-action"][data-value="Estimar…"]').click();
		expect(await allByTestId('palette-option').map((o) => o.getAttribute('data-value'))).toEqual(['30m', '1h 30m', '3h', 'Sin estimar']);
		await browser.keys('1h30');
		await expect(allByTestId('palette-option')[0]).toHaveAttribute('data-value', '90 minutos (1h 30m)');
		await browser.keys(KEY.enter);
		await expect(byTestId('task-estimate')).toHaveText('1h 30m');
	});
});
