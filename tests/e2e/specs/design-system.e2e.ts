import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, clickRowAction, openSettings } from '../support';

/** Resolved value of a `--nx-*` token (lowercase, as the browser returns it). */
const token = (name: string) => browser.execute((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), name);
/** Computed colour of an element's property, and a token's colour resolved by the same browser to compare with. */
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
 * Redesign 1.1, phase 1: higher-contrast tokens in both themes, a dedicated
 * checkbox border (3:1), the button system and column chips tinted with their
 * colour.
 */
describe('Redesign 1.1 visual system', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Probar el sistema visual');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('in light, muted text and warnings are one step darker, and there are control and column tokens', async () => {
		expect(await token('--nx-text-3')).toBe('#5f6674');
		expect(await token('--nx-warn')).toBe('#8a5009');
		expect(await token('--nx-control')).toBe('#858b97');
		expect(await token('--nx-lbt')).toBe('12%');
		expect(await token('--nx-col-prog')).toBe('#1c60c4');
	});

	it('one primary per area: with an empty plan, the empty block\'s «Proponer plan» is primary and the header one secondary', async () => {
		const accent = await resolved('var(--nx-accent-solid)', 'background-color');
		expect(await style('plan-empty-propose', 'background-color')).toBe(accent);
		expect(await style('plan-propose', 'background-color')).not.toBe(accent);
	});

	it('checkboxes use the control border and, when checked, the accent', async () => {
		await clickRowAction('task-plan');
		await expect(byTestId('task-complete')).toBeDisplayed();
		expect(await style('task-complete', 'border-top-color')).toBe(await resolved('var(--nx-control)', 'border-top-color'));
		await byTestId('task-complete').click();
		await browser.waitUntil(async () => (await style('task-complete', 'background-color')) === (await resolved('var(--nx-accent-solid)', 'background-color')), {
			timeoutMsg: 'a checked box is not filled with the accent'
		});
		await byTestId('task-complete').click();
	});

	it('the column chip is tinted with the column colour, without a border', async () => {
		const chip = await browser.execute(() => {
			const text = document.querySelector('[data-testid="plan-row"] [data-testid="task-column"]');
			const el = text?.parentElement as HTMLElement | null;
			return el === null || el === undefined ? null : { bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth };
		});
		expect(chip).not.toBeNull();
		expect(chip!.bg).not.toBe('rgba(0, 0, 0, 0)');
		expect(chip!.border).toBe('0px');
	});

	it('in dark, muted grey and labels get lighter, with a 16 % tint', async () => {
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
