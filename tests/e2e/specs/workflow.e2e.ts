import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, appReady, blur, byTestId, connectGitHub, expectTextContent, fakeGitHub, clickRowAction, logOnRow } from '../support';

const board: FakeProject = {
	id: 'PVT_flow',
	number: 3,
	title: 'Delivery',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{
			id: 'PVTSSF_status',
			name: 'Status',
			dataType: 'SINGLE_SELECT',
			options: [
				{ id: 'opt_todo', name: 'Todo' },
				{ id: 'opt_doing', name: 'In Progress' },
				{ id: 'opt_techval', name: 'Tech validation' },
				{ id: 'opt_done', name: 'Done' }
			]
		},
		{ id: 'PVTF_estimate', name: 'Estimate', dataType: 'NUMBER' },
		{ id: 'PVTF_spent', name: 'Time Spent', dataType: 'NUMBER' }
	]
};

const issue: FakeProjectItem = {
	id: 'PVTI_7',
	content: { type: 'Issue', id: 'I_7', number: 7, title: 'Exportar informes', repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo' }
};

const status = () => fakeGitHub().itemValue('PVTI_7', 'PVTSSF_status');
const spent = () => fakeGitHub().itemValue('PVTI_7', 'PVTF_spent');

async function syncFromPalette(): Promise<void> {
	await blur();
	await browser.keys([KEY.ctrl, 'k']);
	await browser.keys('sincronizar');
	await browser.$('[data-testid="palette-command"][data-value="Sincronizar con GitHub"]').click();
}

/**
 * A Project's workflow: starting the timer moves the issue to In Progress,
 * time is pushed on pause, completing moves it to the chosen column (Tech
 * validation) and syncing doesn't reopen it unless it is moved on GitHub.
 */
describe('Issue workflow', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_flow', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_flow', issue);
		await appReady();
		await connectGitHub('ghp_e2e_flow');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_flow');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
	});

	it('by default, starting and reopening move to In Progress and completing does not move', async () => {
		await expect(byTestId('wf-on-start')).toHaveValue('opt_doing');
		await expect(byTestId('wf-on-complete')).toHaveValue('');
		await expect(byTestId('wf-on-reopen')).toHaveValue('opt_doing');
	});

	it('Tech validation on complete and the time rounding are chosen and remembered', async () => {
		await byTestId('wf-on-complete').selectByAttribute('value', 'opt_techval');
		await expect(byTestId('workflow-saved')).toBeDisplayed();
		await byTestId('wf-rounding').selectByAttribute('value', '5');
		await byTestId('wf-min-delta').selectByAttribute('value', '0');
		await browser.waitUntil(async () => (await byTestId('wf-min-delta').getValue()) === '0');
		await browser.refresh();
		await expect(byTestId('wf-on-complete')).toHaveValue('opt_techval');
		await expect(byTestId('wf-on-start')).toHaveValue('opt_doing');
		await expect(byTestId('wf-rounding')).toHaveValue('5');
		await expect(byTestId('wf-min-delta')).toHaveValue('0');
	});

	it('starting the timer moves the issue to In Progress on GitHub', async () => {
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Exportar informes');
		await browser.waitUntil(async () => status() === 'opt_doing', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to In Progress' });
	});

	it('time is not pushed while the timer runs; on pause it is', async () => {
		// Logging time is a plan action: plan the task first.
		await clickRowAction('task-plan');
		await logOnRow(await byTestId('plan-row'), 20);
		await browser.pause(3_000);
		expect(spent()).toBeUndefined();
		await byTestId('timer-pause').click();
		// In hours with two decimals: 20 min (rounded to 5) is 0.33.
		await browser.waitUntil(async () => spent() === 0.33, { timeout: 15_000, timeoutMsg: 'Time Spent was never 20 minutes after pausing' });
	});

	it('completing moves the issue to Tech validation, and syncing does not reopen it', async () => {
		await byTestId('task-title').click();
		// With the description and comments, the button sits at the bottom where toasts appear: scroll it to the center first.
		await byTestId('detail-complete').scrollIntoView({ block: 'center' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await browser.waitUntil(async () => status() === 'opt_techval', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to Tech validation' });
		await syncFromPalette();
		await browser.pause(3_000);
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
	});

	it('«Deshacer» after completing puts it back where it was, and reopening moves it to the chosen column', async () => {
		// Moved ahead first, so that undoing and reopening lead to different columns.
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Completar');
		await browser.waitUntil(async () => status() === 'opt_doing', { timeout: 15_000, timeoutMsg: 'reopening never moved the issue to In Progress' });
		fakeGitHub().updateItem('PVTI_7', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_todo' } }));
		await syncFromPalette();
		await expectTextContent('detail-column', 'Todo');

		await byTestId('detail-complete').click();
		await browser.waitUntil(async () => status() === 'opt_techval', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to Tech validation' });
		await blur();
		await browser.keys([KEY.ctrl, 'z']);
		await expect(byTestId('detail-complete')).toHaveText('Completar');
		await expectTextContent('detail-column', 'Todo');
		await browser.waitUntil(async () => status() === 'opt_todo', { timeout: 15_000, timeoutMsg: 'undo never put the issue back in Todo' });

		await byTestId('detail-complete').click();
		await browser.waitUntil(async () => status() === 'opt_techval', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to Tech validation again' });
	});

	it('if it is moved back to In Progress on GitHub, syncing reopens it', async () => {
		fakeGitHub().updateItem('PVTI_7', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_doing' } }));
		await syncFromPalette();
		await expect(byTestId('detail-complete')).toHaveText('Completar', { wait: 15_000 });
		await expectTextContent('detail-column', 'In Progress');
	});
});
