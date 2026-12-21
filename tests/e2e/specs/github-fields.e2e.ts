import { $$, browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, estimateWith, fakeGitHub, reloadApp } from '../support';

function issue(status: string, estimate: number): FakeProjectItem {
	return {
		id: 'PVTI_1',
		content: { type: 'Issue', id: 'I_1', number: 1, title: 'Arreglar login', repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: status, PVTF_estimate: estimate }
	};
}

/** Waits until the fake GitHub has `value` in that field of the item. */
async function expectInGitHub(fieldId: string, value: string | number): Promise<void> {
	await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', fieldId) === value, {
		timeoutMsg: `GitHub never got ${fieldId} = ${value} (has ${fakeGitHub().itemValue('PVTI_1', fieldId)})`
	});
}

/**
 * Column and estimate in both directions: what changes on the main screen
 * reaches GitHub, and what changes on GitHub reaches Nexus on sync.
 */
describe('Column and estimate synced with GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_fields', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue('opt_todo', 2));
		await connectGitHub('ghp_e2e_fields');
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(1);
	});

	it('the task shows its column and estimate from GitHub', async () => {
		await expect(byTestId('task-column-select')).toHaveValue('opt_todo');
		await expect(byTestId('task-estimate')).toHaveAttribute('data-minutes', '120');
	});

	it('moving the task to another column moves it on GitHub', async () => {
		await byTestId('task-column-select').selectByAttribute('value', 'opt_doing');
		await expectInGitHub('PVTSSF_status', 'opt_doing');
		expect(fakeGitHub().requests.find((r) => r.operation === 'SetItemSingleSelect')).toMatchObject({
			token: 'ghp_e2e_fields',
			variables: { project: 'PVT_sprint', item: 'PVTI_1', field: 'PVTSSF_status', option: 'opt_doing' }
		});
	});

	it('changing the estimate writes it to GitHub in hours', async () => {
		await estimateWith('task-estimate', 90);
		await expectInGitHub('PVTF_estimate', 1.5);
	});

	it('what changes on GitHub reaches Nexus when the app opens', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue('opt_todo', 3));
		await reloadApp();
		await expect(byTestId('sync-status')).toHaveText(expect.stringContaining('Sincronizado a las'));
		await expect(byTestId('task-column-select')).toHaveValue('opt_todo');
		await expect(byTestId('task-estimate')).toHaveAttribute('data-minutes', '180');
	});
});
