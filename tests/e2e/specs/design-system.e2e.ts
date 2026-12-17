import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, clickRowAction, openSettings } from '../support';

/** Valor resuelto de un token `--nx-*` (en minúsculas, como lo da el navegador). */
const token = (name: string) => browser.execute((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), name);
/** Color calculado de una propiedad de un elemento, y el de un token pasado por el mismo navegador para comparar. */
const style = (testId: string, property: string) =>
	browser.execute((id, prop) => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!).getPropertyValue(prop), testId, property);
const resolved = (cssValue: string, property: string) =>
	browser.execute(
		(value, prop) => {
			const probe = document.createElement('span');
			probe.style.setProperty(prop, value);
			document.body.append(probe);
			const out = getComputedStyle(probe).getPropertyValue(prop);
			probe.remove();
			return out;
		},
		cssValue,
		property
	);

/**
 * Rediseño 1.1, fase 1: tokens con más contraste en los dos temas, un borde
 * propio para casillas (3:1), el sistema de botones y los chips de columna
 * teñidos con su color.
 */
describe('Sistema visual del rediseño 1.1', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Probar el sistema visual');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('en claro, el texto atenuado y los avisos van un paso más oscuros, y hay tokens de control y de columna', async () => {
		expect(await token('--nx-text-3')).toBe('#5f6674');
		expect(await token('--nx-warn')).toBe('#8a5009');
		expect(await token('--nx-control')).toBe('#858b97');
		expect(await token('--nx-lbt')).toBe('12%');
		expect(await token('--nx-col-prog')).toBe('#1c60c4');
	});

	it('un solo primario por zona: con el plan vacío, «Proponer plan» del bloque vacío; el de la cabecera, secundario', async () => {
		const accent = await resolved('var(--nx-accent-solid)', 'background-color');
		expect(await style('plan-empty-propose', 'background-color')).toBe(accent);
		expect(await style('plan-propose', 'background-color')).not.toBe(accent);
	});

	it('las casillas usan el borde de control y, marcadas, el acento', async () => {
		await clickRowAction('task-plan');
		await expect(byTestId('task-complete')).toBeDisplayed();
		expect(await style('task-complete', 'border-top-color')).toBe(await resolved('var(--nx-control)', 'border-top-color'));
		await byTestId('task-complete').click();
		await browser.waitUntil(async () => (await style('task-complete', 'background-color')) === (await resolved('var(--nx-accent-solid)', 'background-color')), {
			timeoutMsg: 'a checked box is not filled with the accent'
		});
		await byTestId('task-complete').click();
	});

	it('el chip de columna va teñido del color de la columna, sin borde', async () => {
		const chip = await browser.execute(() => {
			const text = document.querySelector('[data-testid="plan-row"] [data-testid="task-column"]');
			const el = text?.parentElement as HTMLElement | null;
			return el === null || el === undefined ? null : { bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth };
		});
		expect(chip).not.toBeNull();
		expect(chip!.bg).not.toBe('rgba(0, 0, 0, 0)');
		expect(chip!.border).toBe('0px');
	});

	it('en oscuro suben el gris atenuado y las etiquetas, con el tinte al 16 %', async () => {
		await openSettings('apariencia');
		await byTestId('theme-dark').click();
		await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset['theme'])) === 'dark');
		expect(await token('--nx-text-3')).toBe('#9099ac');
		expect(await token('--nx-text-2')).toBe('#b3bbca');
		expect(await token('--nx-control')).toBe('#5d677d');
		expect(await token('--nx-lbt')).toBe('16%');
		expect(await token('--nx-lb-red')).toBe('#ff9a9a');
		await byTestId('theme-light').click();
	});
});
