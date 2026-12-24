import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, desktopNotifications, expectTextContent, openSettings, reloadApp } from '../support';

const inHooks = (name: string) => join(process.env['NEXUS_DATA_DIR']!, 'hooks', name);
const log = () => (existsSync(inHooks('log')) ? readFileSync(inHooks('log'), 'utf8').trim().split('\n') : []);
const waitLog = (lines: string[]) => browser.waitUntil(() => JSON.stringify(log()) === JSON.stringify(lines), { timeoutMsg: `the hooks never wrote ${lines.join(', ')}` });
const phase = (name: string) => expect(byTestId('deep-work')).toHaveAttribute('data-phase', name);

/** The session reads the clock on every tick: moving it forward ends it. */
const skipMinutes = (minutes: number) =>
	browser.execute((ms) => {
		const real = Date.now.bind(Date);
		Date.now = () => real() + ms;
	}, minutes * 60_000);

describe('Deep Work', () => {
	before(async () => {
		mkdirSync(join(process.env['NEXUS_DATA_DIR']!, 'hooks'));
		for (const event of ['start', 'end']) writeFileSync(inHooks(`deep-work-${event}`), `#!/bin/sh\necho "${event} $NEXUS_TASK_TITLE $NEXUS_MINUTES" >> log\n`, { mode: 0o755 });
		await appReady();
		await byTestId('task-new-title').setValue('Escribir el informe');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
	});

	it('D opens it on the task of the detail, and Esc leaves without starting anything', async () => {
		await blur();
		await browser.keys('d');
		await phase('choosing');
		await expect(byTestId('deep-work-title')).toHaveText('Escribir el informe');
		await browser.keys(KEY.escape);
		await expect(byTestId('deep-work')).not.toBeExisting();
		await expect(byTestId('drawer')).toBeDisplayed();
		expect(log()).toEqual([]);
	});

	it('a session times the task, counts down, runs the start script and lets no other shortcut through', async () => {
		await byTestId('detail-deep-work').click();
		await browser.keys('1');
		await phase('working');
		await expect(byTestId('deep-work-clock')).toHaveText(expect.stringMatching(/^2[45]:\d\d$/));
		await waitLog(['start Escribir el informe 25']);
		await browser.keys([KEY.alt, '2']);
		await browser.keys(KEY.escape);
		await phase('working');
		expect(new URL(await browser.getUrl()).pathname.startsWith('/inbox')).toBe(false);
	});

	it('when the time is up it says so on the desktop, runs the end script and keeps the timer', async () => {
		await skipMinutes(25);
		await phase('finished');
		await waitLog(['start Escribir el informe 25', 'end Escribir el informe 25']);
		expect(desktopNotifications()).toEqual([['Sesión de 25 minutos terminada', 'Escribir el informe']]);
		await byTestId('deep-work-leave').click();
		await expectTextContent('timer-task', 'Escribir el informe');
	});

	it('ending early also runs the end script, once', async () => {
		await reloadApp();
		await expect(byTestId('drawer')).toBeDisplayed();
		await byTestId('detail-deep-work').click();
		await browser.$('[data-testid="deep-work-start"][data-minutes="50"]').click();
		await phase('working');
		await byTestId('deep-work-stop').click();
		await expect(byTestId('deep-work')).not.toBeExisting();
		await browser.waitUntil(() => log().length === 4);
		expect(log().slice(2)).toEqual(['start Escribir el informe 50', 'end Escribir el informe 50']);
		expect(desktopNotifications()).toHaveLength(1);
	});

	it('Settings shows the folder and which scripts are ready', async () => {
		await byTestId('drawer-close').click();
		await openSettings('preferencias');
		await expect(byTestId('deep-work-folder')).toHaveText(join(process.env['NEXUS_DATA_DIR']!, 'hooks'));
		expect(await browser.execute(() => [...document.querySelectorAll('[data-testid="deep-work-script"]')].map((s) => s.getAttribute('data-found')))).toEqual(['true', 'true']);
	});
});
