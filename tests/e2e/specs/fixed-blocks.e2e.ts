import { browser, expect } from '@wdio/globals';
import { KEY, appReady, blur, byTestId, openSettings, reloadApp, textsOf } from '../support';

const weekday = (new Date().getDay() + 6) % 7;
const day = (index: number) => browser.$(`[data-testid="fixed-block-day"][data-day="${index}"]`);

const capacityLeft = (amount: string) =>
	browser.waitUntil(async () => String(await byTestId('db-status').getProperty('textContent')).endsWith(` · ${amount} de capacidad`), { timeoutMsg: `the day never had ${amount} left` });

describe('Fixed blocks of the week', () => {
	before(async () => {
		await appReady();
	});

	it('one without a valid time is not added', async () => {
		await openSettings('preferencias');
		await byTestId('fixed-block-new-title').setValue('Comida');
		await byTestId('fixed-block-new-start').setValue('15');
		await byTestId('fixed-block-new-end').setValue('14');
		await byTestId('fixed-block-add').click();
		await expect(byTestId('fixed-block-error')).toHaveText(expect.stringContaining('El fin tiene que ser posterior'));
		await expect(byTestId('fixed-block')).not.toBeExisting();
	});

	it('one for every day is taken off the capacity of Today, also after a reload', async () => {
		await byTestId('fixed-block-new-end').setValue('1630');
		for (const index of [5, 6]) await day(index).click();
		await byTestId('fixed-block-add').click();
		await expect(byTestId('fixed-block')).toHaveText(expect.stringContaining('15:00–16:30'));
		expect(await textsOf('fixed-block-days')).toEqual(['todos los días']);
		await byTestId('nav-home').click();
		await appReady();
		await reloadApp();
		await appReady();
		await expect(byTestId('capacity-reserved')).toHaveText('1h 30m');
		await capacityLeft('4h 30m');
		await expect(byTestId('capacity-input')).toHaveValue('6');
	});

	it('the week shows what each day has left', async () => {
		await blur();
		await browser.keys([KEY.alt, '6']);
		await browser.waitUntil(async () => (await textsOf('week-load')).join() === Array(7).fill('0m / 4h 30m').join(), { timeoutMsg: 'the week did not take the block off' });
	});

	it('removing it gives the time back, and one for other days does not touch today', async () => {
		await openSettings('preferencias');
		await byTestId('fixed-block-remove').click();
		await expect(byTestId('fixed-block')).not.toBeExisting();
		await byTestId('fixed-block-new-title').setValue('Otro día');
		await byTestId('fixed-block-new-start').setValue('9');
		await byTestId('fixed-block-new-end').setValue('10');
		const other = (weekday + 1) % 7;
		for (let index = 0; index < 7; index++) if (((await day(index).getAttribute('aria-pressed')) === 'true') !== (index === other)) await day(index).click();
		await byTestId('fixed-block-add').click();
		await expect(byTestId('fixed-block')).toBeDisplayed();
		await byTestId('nav-home').click();
		await appReady();
		await capacityLeft('6h');
		await expect(byTestId('capacity-reserved')).not.toBeExisting();
	});
});
