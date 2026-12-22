import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, byTestId, expectTextContent, fillInput, textsOf, appReady, blur, openTimeLog } from '../support';

/** Adds a block from the detail form. */
async function addBlock(from: string, to: string, note = ''): Promise<void> {
	await openTimeLog();
	await byTestId('entry-new-start').setValue(from);
	await byTestId('entry-new-end').setValue(to);
	await fillInput('entry-new-note', note);
	await byTestId('entry-new-add').click();
}

/**
 * Detail of a local task: its time blocks are added, corrected and deleted,
 * and the total is recomputed; it is also timed and completed.
 */
describe('Task detail and time blocks', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Preparar demo');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
	});

	it('shows the task with no time logged', async () => {
		await expect(byTestId('detail-title')).toHaveText('Preparar demo');
		await expect(byTestId('detail-issue')).toHaveText('tarea local');
		await expect(byTestId('entries-empty')).toBeDisplayed();
		await expect(byTestId('detail-tracked')).toHaveText('0m');
	});

	it('a block ending before it starts is rejected', async () => {
		await addBlock('10:00', '09:00');
		await expect(byTestId('detail-error')).toBeDisplayed();
		await expect(byTestId('entries-empty')).toBeDisplayed();
	});

	it('adding blocks adds their duration to the total', async () => {
		await addBlock('09:00', '10:30', 'preparación');
		await expect(byTestId('detail-tracked')).toHaveText('1h 30m');
		await addBlock('11:00', '11:15');
		await expect(byTestId('detail-tracked')).toHaveText('1h 45m');
		expect(await textsOf('entry-duration')).toEqual(['15m', '1h 30m']);
		await expect(byTestId('detail-error')).not.toBeExisting();
	});

	it('correcting a block changes its duration and the total', async () => {
		await (await allByTestId('time-entry'))[1]!.$('[data-testid="entry-edit"]').click();
		await byTestId('entry-end').setValue('10');
		await byTestId('entry-save').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h 15m');
		expect(await textsOf('entry-duration')).toEqual(['15m', '1h']);
	});

	it('deleting a block removes it from the total', async () => {
		await (await allByTestId('time-entry'))[0]!.$('[data-testid="entry-delete"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(1);
		await expect(byTestId('detail-tracked')).toHaveText('1h');
	});

	it('the timer starts from the detail and opens a running block', async () => {
		await byTestId('detail-timer').click();
		await expect(byTestId('detail-timer')).toHaveAttribute('data-running', 'true');
		await expectTextContent('timer-task', 'Preparar demo');
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		// The list is sorted by start time: before 09:00 the fixed 09:00 block sits ahead of the timer.
		expect((await textsOf('entry-range')).filter((r) => r.includes('en marcha'))).toHaveLength(1);
		await byTestId('detail-timer').click();
		await expect(byTestId('timer-resume')).toBeDisplayed();
	});

	it('«Para hoy» only shows while the task is not in today\'s plan', async () => {
		await expect(byTestId('detail-plan')).toBeDisplayed();
		await byTestId('detail-plan').click();
		await expect(byTestId('detail-plan')).not.toBeExisting();
		await expect(byTestId('detail-timer')).toBeDisplayed();

		// P has nothing left to do: no duplicate and no error.
		await blur();
		await browser.keys('p');
		await browser.pause(300);
		await expect(byTestId('detail-error')).not.toBeExisting();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);

		// Reopening the task keeps the button hidden.
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		await byTestId('task-title').click();
		await expect(byTestId('detail-timer')).toBeDisplayed();
		await expect(byTestId('detail-plan')).not.toBeExisting();

		// Out of the plan, it is offered again.
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		await blur();
		await browser.keys('j');
		await expect(byTestId('plan-row')).toHaveAttribute('data-selected', 'true');
		await browser.keys('p');
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(0);
		await byTestId('task-title').click();
		await expect(byTestId('detail-plan')).toBeDisplayed();
	});

	it('completing the task removes it from Pendientes', async () => {
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await byTestId('nav-home').click();
		await expect(byTestId('pending-empty')).toBeDisplayed();
	});
});
