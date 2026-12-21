import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, expectTextContent } from '../support';

async function rowOf(title: string) {
	for (const row of await allByTestId('task-row')) {
		if (String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim() === title) return row;
	}
	throw new Error(`no row ${title}`);
}

/**
 * With a task open in the detail, the top bar timer (and Ctrl+.) starts that
 * task, not the last one timed.
 */
describe('Top bar timer with a task open', () => {
	before(async () => {
		await appReady();
		for (const title of ['Informe', 'Revisar contrato']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		// «Informe» is left as the last one timed.
		await (await rowOf('Informe')).$('[data-testid="task-timer-start"]').click();
		await expectTextContent('timer-task', 'Informe');
		await byTestId('timer-pause').click();
		await expect(byTestId('timer-resume')).toBeDisplayed();
	});

	it('with no detail open, the button resumes the last task', async () => {
		await expect(byTestId('timer-resume')).toHaveText('Reanudar');
	});

	it('with another task\'s detail open, the button starts that one', async () => {
		await (await rowOf('Revisar contrato')).$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
		await expect(byTestId('timer-resume')).toHaveText('Iniciar esta');
		await byTestId('timer-resume').click();
		await expectTextContent('timer-task', 'Revisar contrato');
		await byTestId('timer-pause').click();
		await byTestId('drawer-close').click();
	});

	it('in full screen, Ctrl+. starts the task on screen', async () => {
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Informe');
		// The last one timed was «Revisar contrato»: Ctrl+. must not resume it.
		await blur();
		await browser.keys([KEY.ctrl, '.']);
		await expectTextContent('timer-task', 'Informe');
	});
});
