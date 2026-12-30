import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, expectTextContent, openSettings, reloadApp } from '../support';

const ROUTES = ['/', '/week', '/inbox', '/github', '/kanban', '/estimate', '/settings/apariencia', '/settings/preferencias', '/settings/cuenta', '/settings/datos'];
const lang = () => browser.execute(() => document.documentElement.lang);
const inLanguage = (code: string) => browser.waitUntil(async () => (await lang()) === code, { timeoutMsg: `the interface never changed to ${code}` });
const navText = async () => String(await byTestId('nav-home').getProperty('textContent')).replace(/Alt.*/, '').trim();

async function choose(value: string, code: string) {
	await expect(byTestId('language')).toBeDisplayed();
	await byTestId('language').selectByAttribute('value', value);
	await inLanguage(code);
	await expect(byTestId('language')).toHaveValue(value);
}

describe('Language of the interface', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Informe');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it("starts in the system's", async () => {
		expect(await lang()).toBe('es');
		expect(await navText()).toBe('Hoy');
	});

	it('choosing another changes the texts and the dates, and the timer keeps running', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Informe');
		await openSettings('apariencia');
		await choose('en', 'en');
		expect(await navText()).toBe('Today');
		await expectTextContent('timer-task', 'Informe');
		await byTestId('nav-week').click();
		await expect(byTestId('week-range')).toBeDisplayed();
		const today = new Date().toLocaleDateString('en-GB', { weekday: 'short' });
		await expect(browser.$('[data-testid="week-day"][data-today="true"]')).toHaveText(expect.stringContaining(today));
	});

	it('it is remembered, also without the local copy', async () => {
		await reloadApp();
		await inLanguage('en');
		await browser.execute(() => localStorage.removeItem('nexus.language'));
		await reloadApp();
		await inLanguage('en');
	});

	for (const [code, today] of [
		['pt', 'Hoje'],
		['it', 'Oggi'],
		['fr', 'Aujourd’hui']
	] as const) {
		it(`every screen opens in ${code}`, async () => {
			await blur();
			await browser.keys([KEY.ctrl, ',']);
			await choose(code, code);
			expect(await navText()).toBe(today);
			for (const route of ROUTES) {
				await browser.execute((href) => {
					const link = document.createElement('a');
					link.href = href;
					document.querySelector('[data-testid="content"]')!.append(link);
					link.click();
					link.remove();
				}, route);
				await browser.waitUntil(async () => (new URL(await browser.getUrl()).pathname || '/') === route, { timeoutMsg: `${route} never opened` });
				await browser.pause(150);
				expect(String(await byTestId('content').getProperty('textContent')).trim()).not.toBe('');
			}
		});
	}

	it('and back to the system one', async () => {
		await blur();
		await browser.keys([KEY.ctrl, ',']);
		await choose('system', 'es');
		expect(await navText()).toBe('Hoy');
	});
});
