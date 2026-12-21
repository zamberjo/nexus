import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

const board: FakeProject = {
	id: 'PVT_prio',
	number: 4,
	title: 'Delivery',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'F_status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'todo', name: 'Todo' }, { id: 'done', name: 'Done' }] },
		{ id: 'F_prio', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }] }
	]
};

const issue = (n: number, title: string, prio: string): FakeProjectItem => ({
	id: `PVTI_${n}`,
	content: { type: 'Issue', id: `I_${n}`, number: n, title, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { F_status: 'todo', F_prio: prio }
});

/**
 * P0/P1/P2 priorities from the Project's Priority field: detected on their
 * own, shown with their names, sortable (P0 first), and changing them in
 * Nexus reaches GitHub.
 */
describe('Issue priorities', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_prio', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_prio', issue(1, 'Menor', 'p2'));
		github.addItem('PVT_prio', issue(2, 'Urgente', 'p0'));
		await appReady();
		await connectGitHub('ghp_e2e_prio');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_prio');
		await expect(byTestId('field-status')).toHaveValue('F_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
	});

	it('Settings shows the detected priority field and its options in order', async () => {
		await expect(byTestId('wf-priority-field')).toHaveValue('F_prio');
		expect(await textsOf('wf-priority-option')).toEqual(['P0', 'P1', 'P2']);
	});

	it('the Inbox table shows P0/P2 and sorts with P0 first', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await byTestId('layout-table').click();
		await byTestId('sort-priority').click();
		await browser.waitUntil(async () => (await textsOf('table-priority')).length === 2);
		const first = await textsOf('table-priority');
		// One click sorts by priority; if it ended up ascending, another reverses it.
		if (first[0] !== 'P0') await byTestId('sort-priority').click();
		await browser.waitUntil(async () => JSON.stringify(await textsOf('table-priority')) === '["P0","P2"]', { timeoutMsg: 'P0 never came first' });
		expect(await textsOf('table-title')).toEqual(['Urgente', 'Menor']);
	});

	it('the detail picks between P0, P1 and P2, and the change reaches GitHub', async () => {
		await (await allByTestId('table-title'))[1]!.click();
		await expect(byTestId('detail-title')).toHaveText('Menor');
		// Nexus levels show first and the Project options once it loads: wait for the GitHub ones.
		const optionTexts = () =>
			browser.execute(() => [...document.querySelectorAll('[data-testid="detail-priority"] option')].map((o) => o.textContent?.trim() ?? ''));
		await browser.waitUntil(async () => JSON.stringify(await optionTexts()) === '["Sin prioridad","P0","P1","P2"]', {
			timeoutMsg: 'the priority selector never offered P0, P1 and P2'
		});
		await expect(byTestId('detail-priority')).toHaveValue('medium');
		await byTestId('detail-priority').selectByVisibleText('P1');
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'F_prio') === 'p1', { timeoutMsg: 'GitHub never got P1' });
	});
});
