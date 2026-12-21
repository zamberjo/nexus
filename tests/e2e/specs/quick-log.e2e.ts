import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, textsOf, openTimeLog } from '../support';

/**
 * Log time from a task's detail (full screen here) by giving only the
 * duration: today the block ends now; on another day it goes after what is
 * already logged that day, or at 09:00.
 */
describe('Logging time from the detail', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Revisar contrato');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Revisar contrato');
	});

	it('without a duration nothing can be logged', async () => {
		await openTimeLog();
		await expect(byTestId('quick-log-add')).toBeDisabled();
	});

	it('today, «30m» and Imputar save a block that ends now', async () => {
		await browser.$('[data-testid="quick-log-preset"][data-minutes="30"]').click();
		await expect(byTestId('quick-log-duration')).toHaveValue('30m');
		await expect(byTestId('quick-log-preview')).toBeDisplayed();
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('30m');
		expect(await textsOf('entry-duration')).toEqual(['30m']);
		await expect(byTestId('quick-log-duration')).toHaveValue('');
	});

	it('on an earlier day, the first block starts at 09:00 and the next one follows it', async () => {
		await byTestId('quick-log-date-prev').click();
		await expect(byTestId('quick-log-date-toggle')).toHaveText('Ayer');
		await byTestId('quick-log-duration').setValue('1h30');
		await expect(byTestId('quick-log-preview')).toHaveText('09:00 – 10:30');
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h');

		await byTestId('quick-log-duration').setValue('45');
		await expect(byTestId('quick-log-preview')).toHaveText('10:30 – 11:15');
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h 45m');
		expect((await textsOf('entry-range')).filter((r) => r.startsWith('Ayer'))).toEqual(['Ayer 10:30 – 11:15', 'Ayer 09:00 – 10:30']);
	});

	it('a duration that cannot be parsed logs nothing', async () => {
		await byTestId('quick-log-duration').setValue('un rato');
		await expect(byTestId('quick-log-add')).toBeDisabled();
		await expect(byTestId('quick-log-preview')).not.toBeExisting();
	});
});
