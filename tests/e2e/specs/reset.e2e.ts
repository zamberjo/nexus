import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, openSettings } from '../support';

/** Opens «Borrar todos los datos…» in Settings › Data. */
async function openResetDialog(): Promise<void> {
	await openSettings('datos');
	await byTestId('reset-open').scrollIntoView();
	await byTestId('reset-open').click();
	await expect(byTestId('reset-dialog')).toBeDisplayed();
}

const issue: FakeProjectItem = {
	id: 'PVTI_1',
	content: { type: 'Issue', id: 'I_1', number: 1, title: 'Arreglar login', repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo' }
};

/**
 * Delete all data from Settings: it asks you to type BORRAR, and the app
 * restarts empty, without a GitHub account and with factory settings.
 */
describe('Deleting all data', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_reset', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_reset');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await openSettings('apariencia');
		await byTestId('theme-dark').click();
		await openSettings('preferencias');
		await byTestId('estimate-presets').setValue('30m, 3h');
		await browser.keys(KEY.tab);
		await expect(byTestId('estimate-presets-saved')).toBeDisplayed();
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-new-title').setValue('Tarea local');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
	});

	it('the button deletes nothing until BORRAR is typed, and Cancelar leaves everything as it was', async () => {
		await openResetDialog();
		await expect(byTestId('reset-confirm')).toBeDisabled();
		await byTestId('reset-confirm-input').setValue('borrar');
		await expect(byTestId('reset-confirm')).toBeDisabled();
		await byTestId('reset-cancel').click();
		await expect(byTestId('reset-dialog')).not.toBeExisting();
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
	});

	it('with BORRAR, the app restarts empty and without a GitHub account', async () => {
		await openResetDialog();
		await byTestId('reset-confirm-input').setValue('BORRAR');
		await byTestId('reset-confirm').click();

		await appReady();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(0);
		await expect(allByTestId('nav-project')).toBeElementsArrayOfSize(0);
		await expect(browser.$('html')).not.toHaveAttribute('data-theme', 'dark');

		await openSettings('apariencia');
		await expect(byTestId('theme-system')).toHaveAttribute('aria-pressed', 'true');
		await openSettings('preferencias');
		await expect(byTestId('estimate-presets')).toHaveValue('1h, 2h, 4h, 6h, 8h');
		// No token in the keychain: it asks to connect again.
		await openSettings('cuenta');
		await expect(byTestId('github-token-input')).toBeDisplayed();
	});

	it('the account can be connected again; Projects have to be set up anew', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_reset');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toBeDisplayed();
		await openSettings('projects');
		await expect(byTestId('project-add')).toBeDisplayed();
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(0);
	});
});
