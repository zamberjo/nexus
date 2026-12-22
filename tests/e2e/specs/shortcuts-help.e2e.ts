import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, textsOf } from '../support';

const groupTitles = async (active: boolean) =>
	browser.execute(
		(want) => [...document.querySelectorAll(`[data-testid="shortcuts-group"][data-active="${want}"] [data-testid="shortcuts-group-title"]`)].map((e) => e.textContent?.trim() ?? ''),
		String(active)
	);

async function openHelp() {
	await blur();
	await browser.keys('?');
	await expect(byTestId('shortcuts-help')).toBeDisplayed();
}

async function closeHelp() {
	await browser.keys(KEY.escape);
	await expect(byTestId('shortcuts-help')).not.toBeExisting();
}

/**
 * `?` opens the help with the shortcuts of the current screen (and the
 * global ones); the rest show on request. A task's detail goes full screen
 * with F and comes back with F.
 */
describe('Keyboard shortcuts help', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Revisar contrato');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('on Today it shows the global and Today shortcuts; the rest on request', async () => {
		await openHelp();
		expect(await groupTitles(true)).toEqual(['En cualquier pantalla', 'Hoy']);
		expect(await groupTitles(false)).toEqual([]);
		await byTestId('shortcuts-show-all').click();
		expect(await groupTitles(false)).toEqual(['Semana', 'Bandeja', 'Inbox de GitHub', 'Sin estimar', 'Kanban', 'Detalle de una tarea', 'Ajustes', 'Command Palette']);
		await closeHelp();
	});

	it('reopened, it shows only the current screen again, and in the Inbox those are the Inbox ones', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(byTestId('inbox-list')).toBeDisplayed();
		await openHelp();
		expect(await groupTitles(true)).toEqual(['En cualquier pantalla', 'Bandeja']);
		expect(await groupTitles(false)).toEqual([]);
		await closeHelp();
	});

	it('the Inbox views show their shortcut, Roadmap (V R) included', async () => {
		await blur();
		await browser.keys('v');
		await browser.keys('t');
		await expect(byTestId('layout-roadmap')).toBeDisplayed();
		await expect(byTestId('layout-roadmap')).toHaveText(expect.stringContaining('V'));
		await blur();
		await browser.keys('v');
		await browser.keys('r');
		await browser.waitUntil(async () => new URL(await browser.getUrl()).searchParams.get('view') === 'roadmap', { timeoutMsg: 'V R did not open the roadmap' });
		await blur();
		await browser.keys('v');
		await browser.keys('l');
		await browser.waitUntil(async () => new URL(await browser.getUrl()).searchParams.get('view') === 'list');
	});

	it('with the detail open, the help shows the detail shortcuts as well as the list ones', async () => {
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
		await openHelp();
		expect(await groupTitles(true)).toEqual(['En cualquier pantalla', 'Hoy', 'Detalle de una tarea']);
		await closeHelp();
	});

	it('F turns the detail full screen and F brings it back to the panel', async () => {
		await expect(byTestId('drawer-expand')).toHaveAttribute('aria-label', expect.stringContaining('(F)'));
		await blur();
		await browser.keys('f');
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'), { timeoutMsg: 'F did not open the full screen' });
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
		await expect(byTestId('drawer')).not.toBeExisting();
		await blur();
		await browser.keys('f');
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
	});

	it('the sidebar shows each screen shortcut, the GitHub Inbox and «Sin estimar» included', async () => {
		for (const [nav, keys] of [
			['nav-home', 'Alt1'],
			['nav-inbox', 'Alt2'],
			['nav-kanban', 'Alt3'],
			['nav-github', 'Alt4'],
			['nav-unestimated', 'Alt5'],
			['nav-settings', 'Ctrl,']
		] as const) {
			const text = await browser.execute((id) => [...document.querySelectorAll(`[data-testid="${id}"] kbd`)].map((k) => k.textContent?.trim() ?? '').join(''), nav);
			expect([nav, text]).toEqual([nav, keys]);
		}
	});

	it('? again closes it, and while typing in a field ? is text', async () => {
		await openHelp();
		await browser.keys('?');
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
		await byTestId('task-new-title').click();
		await browser.keys('¿Qué?');
		await expect(byTestId('task-new-title')).toHaveValue('¿Qué?');
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});

	it('it also opens from the Command Palette', async () => {
		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('atajos');
		await browser.$('[data-testid="palette-command"][data-value="Atajos de teclado"]').click();
		await expect(byTestId('palette')).not.toBeExisting();
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		expect(await textsOf('shortcuts-group-title')).toContain('Hoy');
		await byTestId('shortcuts-close').click();
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});

	it('closing the help or the palette gives focus back to where it was', async () => {
		const focusOn = (testId: string) => browser.execute((id) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.focus(), testId);
		const focused = () => browser.execute(() => document.activeElement?.getAttribute('data-testid') ?? null);
		await focusOn('nav-kanban');
		await browser.keys('?');
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		await closeHelp();
		expect(await focused()).toBe('nav-kanban');
		await focusOn('nav-kanban');
		await browser.keys([KEY.ctrl, 'k']);
		await expect(byTestId('palette-input')).toBeFocused();
		await browser.keys(KEY.escape);
		await expect(byTestId('palette')).not.toBeExisting();
		expect(await focused()).toBe('nav-kanban');
	});
});
