import { $$, browser, expect } from '@wdio/globals';
import { sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub, openSettings, clickRowAction, logOnRow, KEY } from '../support';

const setItemNumberRequests = () => fakeGitHub().requests.filter((r) => r.operation === 'SetItemNumber');

/**
 * Pushing logged time end to end: log from the main screen → SQLite →
 * "Sincronizar" in Settings → Rust → fake GitHub, which ends up with baseline +
 * Nexus time in Time Spent.
 */
describe('Pushing logged time to GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_time', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', {
			id: 'PVTI_1',
			content: { type: 'Issue', id: 'I_1', number: 1, title: 'Arreglar login', repository: 'acme/api', assignees: ['octo-nexus'] },
			// Time Spent already had 2 h logged by hand.
			values: { PVTSSF_status: 'opt_doing', PVTF_spent: 2 }
		});

		await connectGitHub('ghp_e2e_time');
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('1 nuevas · 0 actualizadas · 0 quitadas · 0 fuera del filtro');
		expect(setItemNumberRequests()).toEqual([]);
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(1);
	});

	it('logging an amount that cannot be parsed warns and saves nothing', async () => {
		// Logging is a plan action: plan the task first.
		await clickRowAction('task-plan');
		await clickRowAction('task-log', await byTestId('plan-row'));
		await byTestId('task-log-other').click();
		await byTestId('task-log-minutes').setValue('un rato');
		await browser.keys(KEY.enter);
		await expect(byTestId('task-log-minutes')).toHaveAttribute('aria-invalid', 'true');
		await browser.keys(KEY.escape);
		await expect(byTestId('capacity-tracked')).toHaveText('0m');
	});

	it('the timer starts and stops from the task', async () => {
		await byTestId('task-timer-start').click();
		await expect(byTestId('task-timer-stop')).toBeDisplayed();
		await byTestId('task-timer-stop').click();
		await expect(byTestId('task-timer-start')).toBeDisplayed();
	});

	it('logging syncs on its own and GitHub receives the baseline plus the time logged in Nexus', async () => {
		await logOnRow(await byTestId('plan-row'), 30);
		await expect(byTestId('home-error')).not.toBeExisting();

		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'PVTF_spent') === 2.5, {
			timeoutMsg: 'GitHub never got 2.5 h in Time Spent'
		});
		expect(setItemNumberRequests().at(-1)).toMatchObject({
			token: 'ghp_e2e_time',
			variables: { project: 'PVT_sprint', item: 'PVTI_1', field: 'PVTF_spent', value: 2.5 }
		});
		expect(fakeGitHub().itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});

	it('syncing again without logging more does not write again', async () => {
		const before = setItemNumberRequests().length;
		await openSettings('projects');
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('0 nuevas · 0 actualizadas · 0 quitadas · 0 fuera del filtro');
		expect(setItemNumberRequests().length).toBe(before);
		expect(fakeGitHub().itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});
});
