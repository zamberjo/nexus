import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, textsOf, openTimeLog } from '../support';

/** Local `YYYY-MM-DD`, `days` days away from today. */
function localDate(days: number): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The 15th of last month, as the block list shows it («15 oct»). */
function fifteenthOfLastMonth(): { iso: string; label: string } {
	const now = new Date();
	const d = new Date(now.getFullYear(), now.getMonth() - 1, 15);
	const pad = (n: number) => String(n).padStart(2, '0');
	return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-15`, label: d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) };
}

/**
 * Time blocks on earlier days and hand-typed times: the day is picked with
 * ‹ › or the calendar, and times accept `930` or `9:30`.
 */
describe('Time blocks on other days', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Informe mensual');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
	});

	it('the form starts on today and ‹ moves it to yesterday', async () => {
		await openTimeLog();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(0));
		await expect(byTestId('entry-new-date-toggle')).toHaveText('Hoy');
		await byTestId('entry-new-date-prev').click();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(-1));
		await expect(byTestId('entry-new-date-toggle')).toHaveText('Ayer');
	});

	it('times are typed as 930 and shown as 09:30, with the duration beside them', async () => {
		await byTestId('entry-new-start').setValue('930');
		await byTestId('entry-new-end').setValue('1145');
		await expect(byTestId('entry-new-preview')).toHaveText('2h 15m');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h 15m');
		expect(await textsOf('entry-range')).toEqual(['Ayer 09:30 – 11:45']);
		// After adding, the form stays on the same day to keep logging.
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(-1));
	});

	it('the calendar lets you pick a day of last month', async () => {
		const day = fifteenthOfLastMonth();
		await byTestId('entry-new-date-toggle').click();
		await expect(byTestId('entry-new-date-calendar')).toBeDisplayed();
		// The calendar opens on the chosen day's month (yesterday): if yesterday was already last month, don't go back.
		if (localDate(-1).slice(0, 7) !== day.iso.slice(0, 7)) await byTestId('entry-new-date-prev-month').click();
		await browser.$(`[data-testid="entry-new-date-day"][data-date="${day.iso}"]`).click();
		await expect(byTestId('entry-new-date-calendar')).not.toBeExisting();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', day.iso);
		await byTestId('entry-new-start').setValue('16');
		await byTestId('entry-new-end').setValue('17:30');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('3h 45m');
		expect(await textsOf('entry-range')).toEqual(['Ayer 09:30 – 11:45', `${day.label} 16:00 – 17:30`]);
	});

	it('correcting a block lets you change the times and the day', async () => {
		await (await allByTestId('time-entry'))[0]!.$('[data-testid="entry-edit"]').click();
		await expect(byTestId('entry-start')).toHaveValue('09:30');
		await expect(byTestId('entry-date')).toHaveAttribute('data-value', localDate(-1));
		await byTestId('entry-start').setValue('8');
		await byTestId('entry-date-prev').click();
		await expect(byTestId('entry-preview')).toHaveText('3h 45m');
		await byTestId('entry-save').click();
		await expect(byTestId('detail-tracked')).toHaveText('5h 15m');
		expect((await textsOf('entry-range'))[0]).toMatch(/ 08:00 – 11:45$/);
		expect((await textsOf('entry-range'))[0]).not.toMatch(/^Ayer/);
	});

	it('an impossible time is rejected with a warning', async () => {
		await byTestId('entry-new-start').setValue('25:00');
		await byTestId('entry-new-end').setValue('26:00');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-error')).toHaveText(expect.stringContaining('hora de inicio y de fin'));
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
	});
});
