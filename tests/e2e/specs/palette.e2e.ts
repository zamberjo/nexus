import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, blur, byTestId, expectTextContent, textsOf, appReady } from '../support';

async function openPalette(): Promise<void> {
	// Ctrl+K closes one that is still on its way out.
	await expect(byTestId('palette')).not.toBeExisting();
	await blur();
	await browser.keys([KEY.ctrl, 'k']);
	await expect(byTestId('palette-input')).toBeFocused();
}

/** Waits until the palette shows exactly these tasks. */
async function expectTaskResults(titles: string[]): Promise<void> {
	const shown = async () => (await textsOf('palette-task')).map((t) => t.replace(/\s+/g, ' '));
	await browser.waitUntil(async () => JSON.stringify(await shown()) === JSON.stringify(titles.map((t) => `${t} local`)), {
		timeoutMsg: `palette never showed ${titles.join(', ')} (shows ${(await shown()).join(', ')})`
	});
}

const urlPath = async () => new URL(await browser.getUrl()).pathname;

/**
 * Command Palette (Ctrl+K) and navigation shortcuts: search, create, plan and
 * time tasks, and move between screens without the mouse.
 */
describe('Command Palette and shortcuts', () => {
	before(async () => {
		await appReady();
	});

	it('Ctrl+K opens the palette and Esc closes it', async () => {
		await openPalette();
		await browser.keys(KEY.escape);
		await expect(byTestId('palette')).not.toBeExisting();
	});

	it('typing a title that does not exist and Enter creates the task and opens its detail', async () => {
		await openPalette();
		await browser.keys('Escribir informe');
		await expect(allByTestId('palette-command')).toBeElementsArrayOfSize(1);
		await expect(byTestId('palette-command')).toHaveAttribute('data-value', 'Crear tarea «Escribir informe»');
		await browser.keys(KEY.enter);
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Escribir informe');
		expect(new URL(await browser.getUrl()).searchParams.get('task')).not.toBeNull();
	});

	it('searches tasks by text; Alt+Enter plans it for today', async () => {
		await openPalette();
		await browser.keys('Revisar PRs');
		await browser.keys(KEY.enter);
		await expect(byTestId('detail-title')).toHaveText('Revisar PRs');

		await openPalette();
		await browser.keys('informe');
		await expectTaskResults(['Escribir informe']);
		await browser.keys([KEY.alt, KEY.enter]);
		await expect(byTestId('palette')).not.toBeExisting();
		await browser.keys([KEY.alt, '1']);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['Escribir informe', 'Revisar PRs']);
	});

	it('Enter right after typing waits for its results instead of acting on the previous ones', async () => {
		for (const title of ['Escribir informe', 'Revisar PRs']) {
			await openPalette();
			await expect(allByTestId('palette-task')).toBeElementsArrayOfSize(2);
			// All in one go, so that Enter comes before the search answers.
			await browser.keys([...title.slice(0, 5), KEY.enter]);
			await expect(byTestId('detail-title')).toHaveText(title);
		}
	});

	it('Ctrl+Enter on a task starts its timer', async () => {
		await openPalette();
		await browser.keys('revisar');
		await expectTaskResults(['Revisar PRs']);
		await browser.keys([KEY.ctrl, KEY.enter]);
		await expectTextContent('timer-task', 'Revisar PRs');
	});

	it('the commands, Alt+1/2 and Ctrl+, lead to each screen', async () => {
		await openPalette();
		await browser.keys('kanban');
		await browser.keys(KEY.enter);
		await browser.waitUntil(async () => (await urlPath()) === '/kanban');

		await blur();
		await browser.keys([KEY.ctrl, ',']);
		await browser.waitUntil(async () => (await urlPath()) === '/settings/apariencia');
		await browser.keys([KEY.alt, '1']);
		await browser.waitUntil(async () => (await urlPath()) === '/');
		await expect(byTestId('day-title')).toBeDisplayed();
	});

	it('highlights the search, previews the chosen task on the right and Tab filters by type', async () => {
		await appReady();
		await openPalette();
		await browser.keys('informe');
		await expectTaskResults(['Escribir informe']);
		expect(await textsOf('palette-mark')).toEqual(['informe']);
		await expect(byTestId('palette-preview-title')).toHaveText('Escribir informe');
		await expect(byTestId('palette-preview-estimate')).toHaveText('sin estimar');
		await browser.keys(KEY.tab);
		await expect(byTestId('palette')).toHaveAttribute('data-tab', 'tasks');
		await expect(allByTestId('palette-command')).toBeElementsArrayOfSize(0);
		await expect(allByTestId('palette-task')).toBeElementsArrayOfSize(1);
		await browser.keys(KEY.tab);
		await expect(byTestId('palette')).toHaveAttribute('data-tab', 'actions');
		await expect(allByTestId('palette-task')).toBeElementsArrayOfSize(0);
		expect(await allByTestId('palette-action').map((a) => a.getAttribute('data-value'))).toContain('Planificar para hoy');
		await browser.keys(KEY.tab);
		await expect(byTestId('palette')).toHaveAttribute('data-tab', 'nav');
		// «Ir a» also filters by the typed text: with no text, every screen.
		await expect(allByTestId('palette-command')).toBeElementsArrayOfSize(0);
		for (let i = 0; i < 'informe'.length; i++) await browser.keys(KEY.backspace);
		await browser.waitUntil(async () => (await allByTestId('palette-command').map((c) => c.getAttribute('data-value'))).includes('Ir a Inbox de GitHub'), { timeoutMsg: 'the screens were not listed' });
		await expect(byTestId('palette-preview')).not.toExist();
		await browser.keys(KEY.escape);
	});

	it('with no matches it says so, offers to create the task and suggests what to try', async () => {
		await openPalette();
		await browser.keys('zxqw');
		await expect(byTestId('palette-no-results')).toHaveText('Sin coincidencias para «zxqw»');
		await expect(byTestId('palette-command')).toHaveAttribute('data-value', 'Crear tarea «zxqw»');
		await expect(byTestId('palette-tips')).toBeDisplayed();
		await expect(byTestId('palette-preview')).not.toExist();
		await browser.keys(KEY.escape);
	});
});
