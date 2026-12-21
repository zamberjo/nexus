import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, commitInput, pickDayFromToday, reloadApp, textsOf, openTimeLog, clickRowAction } from '../support';

const taskParam = async () => new URL(await browser.getUrl()).searchParams.get('task');
/** URL path; in Tauri (`tauri://localhost?…`) the root comes as `''`. */
const urlPath = async () => new URL(await browser.getUrl()).pathname || '/';

/** Pending or plan row with that title. */
async function rowOf(title: string) {
	for (const row of await browser.$$('[data-testid="task-row"], [data-testid="plan-row"]')) {
		const text = String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim();
		if (text === title) return row;
	}
	throw new Error(`no row for ${title}`);
}

/**
 * Detail drawer and toasts: open a task without leaving the view, move to the
 * next one with j/k, edit it, close it with Esc or expand it, and undo actions
 * from the toast or with Ctrl+Z.
 */
describe('Detail drawer and undo', () => {
	before(async () => {
		await appReady();
		for (const title of ['Uno', 'Dos', 'Tres']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});

	it('opening a task shows its detail over the view, which stays there', async () => {
		await (await rowOf('Dos')).$('[data-testid="task-title"]').click();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Dos');
		await expect(byTestId('drawer-position')).toHaveText('2 de 3');
		await expect(byTestId('day-title')).toBeDisplayed();
		expect(await urlPath()).toBe('/');
		expect(await taskParam()).not.toBeNull();
	});

	it('j and k move to the next and previous task without closing', async () => {
		await blur();
		await browser.keys('j');
		await expect(byTestId('detail-title')).toHaveText('Tres');
		await expect(byTestId('drawer-position')).toHaveText('3 de 3');
		await browser.keys('k');
		await expect(byTestId('detail-title')).toHaveText('Dos');
	});

	it('priority and due date are saved and the drawer stays open after a reload', async () => {
		await byTestId('detail-priority').selectByAttribute('value', 'high');
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
		await pickDayFromToday('detail-due', 1);
		await expect(byTestId('detail-priority')).toHaveValue('high');
		await reloadApp();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Dos');
		await expect(byTestId('detail-priority')).toHaveValue('high');
		const tomorrow = new Date();
		tomorrow.setDate(tomorrow.getDate() + 1);
		const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
		await expect(byTestId('detail-due')).toHaveAttribute('data-value', iso);
	});

	it('«Quitar» clears the task\'s due date', async () => {
		await byTestId('detail-due-toggle').click();
		await byTestId('detail-due-clear').click();
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
		await reloadApp();
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
	});

	it('Esc closes it', async () => {
		await blur();
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		expect(await taskParam()).toBeNull();
	});

	it('it can be opened full screen', async () => {
		await (await rowOf('Uno')).$('[data-testid="task-title"]').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => (await urlPath()).startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Uno');
		await expect(byTestId('drawer')).not.toBeExisting();
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});

	it('completing shows «Deshacer», which reopens it', async () => {
		await clickRowAction('task-plan', await rowOf('Uno'));
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		await (await rowOf('Uno')).$('[data-testid="task-complete"]').click();
		await expect(byTestId('toast-message')).toHaveText('Completada «Uno»');
		await expect((await rowOf('Uno')).$('[data-testid="task-complete"]')).toBeSelected();
		await byTestId('toast-action').click();
		await expect((await rowOf('Uno')).$('[data-testid="task-complete"]')).not.toBeSelected();
	});

	it('Ctrl+Z undoes removing a task from the plan', async () => {
		await clickRowAction('plan-remove', await rowOf('Uno'));
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await blur();
		await browser.keys([KEY.ctrl, 'z']);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('toast')).toEqual([]);
	});

	it('deleting a time block can be undone', async () => {
		await (await rowOf('Dos')).$('[data-testid="task-title"]').click();
		await openTimeLog();
		await byTestId('entry-new-start').setValue('9:00');
		await byTestId('entry-new-end').setValue('10:00');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h');
		await byTestId('entry-delete').click();
		await expect(byTestId('detail-tracked')).toHaveText('0m');
		await expect(byTestId('toast-message')).toHaveText('Bloque borrado');
		await byTestId('toast-action').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h');
	});
});
