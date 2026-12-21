import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, clickRowAction, commitInput, connectGitHub, dragTo, fakeGitHub, fillInput, pickDayFromToday, reloadApp, textsOf } from '../support';

function issue(number: number, title: string, status: string, labels: string[], estimateHours: number | null, inReview = false): FakeProjectItem {
	const values: Record<string, string | number> = { PVTSSF_status: status };
	if (estimateHours !== null) values['PVTF_estimate'] = estimateHours;
	return {
		id: `PVTI_${number}`,
		content: {
			type: 'Issue',
			id: `I_${number}`,
			number,
			title,
			repository: 'acme/api',
			assignees: ['octo-nexus'],
			labels: labels.map((name) => ({ name, color: name === 'bug' ? 'd73a4a' : '1d76db' })),
			pullRequests: inReview
				? [{ id: `PR_${number}`, number: number + 100, title: 'fix', repository: 'acme/api', state: 'OPEN', reviewDecision: 'REVIEW_REQUIRED', updatedAt: '2026-11-02T10:00:00Z' }]
				: []
		},
		values
	};
}

const rowTitles = (testId: 'inbox-title' | 'table-title') => textsOf(testId);
const urlParam = async (key: string) => new URL(await browser.getUrl()).searchParams.get(key);

/** Local civil date `days` days from now, as an `<input type="date">` writes it. */
function inDays(days: number): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The Inbox: every task in List, Table or Roadmap, with combinable filters
 * that survive switching views, and saved views in the sidebar.
 */
describe('Inbox with views, filters and saved views', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Arreglar login con SSO', 'opt_todo', ['bug', 'auth'], 3, true));
		github.addItem('PVT_sprint', issue(2, 'Timeout en la exportación CSV', 'opt_doing', ['bug'], 2));
		github.addItem('PVT_sprint', issue(3, 'Documentar endpoints', 'opt_todo', ['docs'], null));
		await appReady();
		await connectGitHub('ghp_e2e_inbox');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('3 nuevas'));
		// A local task with a due date, for the roadmap.
		await byTestId('nav-home').click();
		await byTestId('task-new-title').setValue('Preparar demo');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(4);
		const demo = (await allByTestId('task-row'))[3]!;
		await demo.$('[data-testid="task-title"]').click();
		await pickDayFromToday('detail-due', 3);
		await byTestId('drawer-close').click();
	});

	it('Alt+2 opens the Inbox as a list, grouped by column in GitHub order', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
		expect(await textsOf('inbox-group-name')).toEqual(['Todo', 'In Progress', 'Tareas locales']);
		expect(await textsOf('label')).toContain('bug');
	});

	it('j and Enter open the task in the drawer', async () => {
		await blur();
		await browser.keys('j');
		await browser.keys(KEY.enter);
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Arreglar login con SSO');
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
	});

	it('a label filter keeps only those tasks and shows as a chip', async () => {
		await byTestId('filter-add').click();
		await browser.$('[data-testid="filter-kind"][data-kind="label"]').click();
		await browser.$('[data-testid="filter-option"][data-value="bug"]').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		await blur();
		await browser.keys(KEY.escape);
	});

	it('V T switches to the table keeping the filter; columns sort', async () => {
		await blur();
		await browser.keys('v');
		await browser.keys('t');
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		await byTestId('sort-estimate').click();
		expect(await rowTitles('table-title')).toEqual(['Timeout en la exportación CSV', 'Arreglar login con SSO']);
		await byTestId('sort-estimate').click();
		expect(await rowTitles('table-title')).toEqual(['Arreglar login con SSO', 'Timeout en la exportación CSV']);
	});

	it('saving the view adds it to the sidebar with its task count', async () => {
		await byTestId('view-save').click();
		await byTestId('view-name').setValue('Bugs');
		await browser.keys(KEY.enter);
		await expect(allByTestId('nav-saved-view')).toBeElementsArrayOfSize(1);
		expect(await textsOf('saved-view-name')).toEqual(['Bugs']);
		expect(await textsOf('saved-view-count')).toEqual(['2']);
	});

	it('removing the chip shows everything; the saved view brings it back, also after a reload', async () => {
		await byTestId('filter-chip-remove').click();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(4);
		await byTestId('nav-saved-view').click();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		expect(await urlParam('sort')).toBe('estimate');
		await reloadApp();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		await expect(byTestId('breadcrumb')).toHaveText(expect.stringContaining('Bugs'));
	});

	it('search filters within the view', async () => {
		await byTestId('inbox-search').setValue('csv');
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(1);
		await fillInput('inbox-search', ''); // clearValue doesn't fire `input` in WebKit
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
	});

	it('the roadmap draws tasks with a due date and leaves the rest under “No due date”', async () => {
		await byTestId('filter-chip-remove').click();
		await byTestId('layout-roadmap').click();
		await expect(allByTestId('roadmap-bar')).toBeElementsArrayOfSize(1);
		await expect(byTestId('roadmap-undated-count')).toHaveText('3');
		await expect(allByTestId('roadmap-undated-chip')).toBeElementsArrayOfSize(3);
	});

	it('dragging a task from “No due date” to a week gives it that date', async () => {
		await dragTo('[data-testid="roadmap-undated-chip"]:nth-child(1)', '[data-testid="roadmap-week"][data-week="2"]');
		await expect(allByTestId('roadmap-bar')).toBeElementsArrayOfSize(2, { wait: 10_000 });
		await expect(byTestId('roadmap-undated-count')).toHaveText('2');
	});

	it('when nothing matches the filters, it says so and offers to clear them', async () => {
		await byTestId('layout-list').click();
		await byTestId('filter-add').click();
		await byTestId('filter-unestimated').click();
		await byTestId('filter-add').click();
		await browser.$('[data-testid="filter-kind"][data-kind="label"]').click();
		await browser.$('[data-testid="filter-option"][data-value="bug"]').click();
		await expect(byTestId('inbox-empty')).toBeDisplayed();
		await blur();
		await browser.keys(KEY.escape);
		await byTestId('inbox-clear').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
	});

	it("the list groups by column with each group's estimate, and a group collapses", async () => {
		await expect(byTestId('inbox-estimated')).toBeDisplayed();
		const groups = await allByTestId('inbox-group-header');
		const before = (await allByTestId('inbox-row')).length;
		await groups[0]!.$('[data-testid="inbox-group-toggle"]').click();
		await browser.waitUntil(async () => (await allByTestId('inbox-row')).length < before, { timeoutMsg: 'folding a group did not hide its rows' });
		await groups[0]!.$('[data-testid="inbox-group-toggle"]').click();
		await browser.waitUntil(async () => (await allByTestId('inbox-row')).length === before);
	});

	it('in comfortable density, “+ day” plans the task for today', async () => {
		await byTestId('density-comfortable').click();
		const row = (await allByTestId('inbox-row'))[0]!;
		await clickRowAction('inbox-plan', row);
		await browser.waitUntil(async () => (await textsOf('toast')).includes('Planificada para hoy'), { timeoutMsg: '+ día did not plan the task' });
		await byTestId('density-compact').click();
	});

	it('a saved view can be deleted', async () => {
		await byTestId('nav-saved-view').moveTo();
		await byTestId('saved-view-delete').click();
		await expect(allByTestId('nav-saved-view')).toBeElementsArrayOfSize(0);
	});
});
