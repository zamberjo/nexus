import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, commitInput, expectTextContent, openSettings, setSystemIdle, textsOf, clickRowAction } from '../support';

/** Simulates the user being away for `ms` and coming back: the app polls the system every 2 s. */
async function awayAndBack(ms: number): Promise<void> {
	setSystemIdle(ms);
	await browser.pause(3_000);
	setSystemIdle(0);
	await expect(byTestId('idle-prompt')).toBeDisplayed({ wait: 10_000 });
}

const offersOnly = (title: string) =>
	browser.waitUntil(async () => JSON.stringify(await textsOf('idle-task-title')) === JSON.stringify([title]), { timeoutMsg: `the prompt never offered only ${title}` });

async function rowOf(title: string) {
	for (const row of await browser.$$('[data-testid="task-row"], [data-testid="plan-row"]')) {
		if (String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim() === title) return row;
	}
	throw new Error(`no row ${title}`);
}

/**
 * On returning after a while without mouse or keyboard, the app asks what you
 * were doing: log it to a task, a break (taken off the timer) or carry on with
 * what was running.
 */
describe('Idle period', () => {
	before(async () => {
		await appReady();
		for (const title of ['Informe', 'Reunión de equipo']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		await clickRowAction('task-plan', await rowOf('Reunión de equipo'));
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});

	it('is on at 10 minutes by default and can be changed in Settings', async () => {
		await openSettings('preferencias');
		await expect(byTestId('pref-idle-enabled')).toBeSelected();
		await expect(byTestId('pref-idle-minutes')).toHaveValue('10');
		await expect(byTestId('pref-idle-unavailable')).not.toBeExisting();
		await commitInput('pref-idle-minutes', '1');
		await browser.waitUntil(async () => (await byTestId('pref-idle-minutes').getValue()) === '1');
		await byTestId('nav-home').click();
		await appReady();
	});

	it('less time than the threshold does not ask', async () => {
		setSystemIdle(30_000);
		await browser.pause(3_000);
		setSystemIdle(0);
		await browser.pause(3_000);
		await expect(byTestId('idle-prompt')).not.toBeExisting();
	});

	it('without a timer, the period is logged to the chosen task', async () => {
		await awayAndBack(5 * 60_000);
		await expect(byTestId('idle-minutes')).toHaveText('5m');
		await expect(byTestId('idle-keep')).not.toBeExisting();
		await offersOnly('Reunión de equipo');
		await byTestId('idle-search').setValue('informe');
		await offersOnly('Informe');
		await byTestId('idle-search').setValue('reunión');
		await offersOnly('Reunión de equipo');
		await byTestId('idle-task').click();
		await expect(byTestId('idle-prompt')).not.toBeExisting();

		await (await rowOf('Reunión de equipo')).$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-tracked')).toHaveText('5m');
		expect(await textsOf('entry-duration')).toEqual(['5m']);
		await byTestId('drawer-close').click();
	});

	it('with the timer running, a break is taken off: the block is cut and starts again', async function () {
		this.timeout(120_000);
		await (await rowOf('Informe')).$('[data-testid="task-timer-start"]').click();
		await expectTextContent('timer-task', 'Informe');
		// The idle period has to start after the timer starts: one real minute.
		await browser.pause(62_000);
		await awayAndBack(61_000);
		await expect(byTestId('idle-keep')).toHaveText(expect.stringContaining('Informe'));
		await byTestId('idle-break').click();
		await expect(byTestId('idle-prompt')).not.toBeExisting();

		await expectTextContent('timer-task', 'Informe');
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		const ranges = await textsOf('entry-range');
		expect(ranges.filter((r) => r.includes('en marcha'))).toHaveLength(1);
		// The time tracked before leaving is only the second or so between starting and going idle.
		await expect(byTestId('detail-tracked')).toHaveText('0m');
		await byTestId('drawer-close').click();
	});

	it('"I was still on the task" (or Esc) leaves the timer as it was', async () => {
		await awayAndBack(61_000);
		await browser.keys(KEY.escape);
		await expect(byTestId('idle-prompt')).not.toBeExisting();
		await expectTextContent('timer-task', 'Informe');
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		await byTestId('drawer-close').click();
	});
});
