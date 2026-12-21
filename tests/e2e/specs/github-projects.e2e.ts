import { $, $$, expect } from '@wdio/globals';
import { archivedBoard, personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub, nonSyncRequestsSince, reloadApp } from '../support';

/**
 * Choosing a Project v2 and mapping its Custom Fields from Settings: UI → core →
 * Rust (token from the keychain) → fake GitHub, and the configuration in SQLite.
 * The tests run in order and share the app.
 */
describe('GitHub Projects v2 from Settings', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_projects', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.addProject(archivedBoard);
		await connectGitHub('ghp_e2e_projects');
	});

	it('a freshly connected account follows no Project', async () => {
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await expect(byTestId('project-config')).not.toBeExisting();
	});

	it('offers the open Projects of the user and their organizations', async () => {
		await byTestId('project-add').click();
		const options = $$('[data-testid="project-select"] option');
		await expect(options).toBeElementsArrayOfSize(3);
		expect(await options.map((o) => o.getText())).toEqual(['Elige un Project…', 'acme#7 · Sprint board', 'octo-nexus#1 · Personal']);
		expect(fakeGitHub().requests.at(-1)).toMatchObject({ token: 'ghp_e2e_projects', operation: 'ViewerProjects' });
	});

	it('choosing one proposes the mapping by name and only offers fields of the right type', async () => {
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		expect(await $$('[data-testid="field-status"] option').map((o) => o.getText())).toEqual(['Status (3 opciones)', 'Priority (1 opciones)']);
		expect(await $$('[data-testid="field-time-spent"] option').map((o) => o.getText())).toEqual(['No sincronizar', 'Estimate', 'Time Spent']);
	});

	it('by default imports only issues assigned to me and excludes the Done column', async () => {
		await expect(byTestId('filter-only-mine')).toBeSelected();
		const excluded = $$('[data-testid="filter-exclude"]');
		expect(await excluded.map((c) => c.getValue())).toEqual(['opt_todo', 'opt_doing', 'opt_done']);
		expect(await excluded.map((c) => c.isSelected())).toEqual([false, false, true]);
	});

	it('saving adds it with the Status options as columns', async () => {
		await byTestId('field-time-unit').selectByAttribute('value', 'minutes');
		await byTestId('project-save').click();
		await expect(byTestId('project-name')).toHaveText('acme#7 · Sprint board');
		await expect(byTestId('project-columns-chips')).toBeDisplayed();
		expect(String(await byTestId('project-columns').getProperty('textContent'))).toBe('Todo · In Progress · Done');
		await expect(byTestId('project-time-field')).toHaveText('Tiempo imputado: se sincroniza en minutos');
		await expect(byTestId('project-filter')).toHaveText('Importa las asignadas a mí, salvo en Done');
		await expect(byTestId('projects-empty')).not.toBeExisting();
		await expect(byTestId('project-select')).not.toBeExisting();
		await expect(byTestId('projects-error')).not.toBeExisting();
	});

	it('the import filter can be changed later', async () => {
		await byTestId('filter-edit').click();
		await byTestId('filter-only-mine').click();
		await $('[data-testid="filter-exclude"][value="opt_todo"]').click();
		await byTestId('filter-save').click();
		await expect(byTestId('project-filter')).toHaveText('Importa las de cualquiera, salvo en Todo, Done');
	});

	it('the configuration survives reloading the app (GitHub is only called to sync)', async () => {
		const before = fakeGitHub().requests.length;
		await reloadApp();
		await expect(byTestId('project-name')).toHaveText('acme#7 · Sprint board');
		await expect(byTestId('project-columns-chips')).toBeDisplayed();
		expect(String(await byTestId('project-columns').getProperty('textContent'))).toBe('Todo · In Progress · Done');
		await expect(byTestId('project-filter')).toHaveText('Importa las de cualquiera, salvo en Todo, Done');
		expect(nonSyncRequestsSince(before)).toEqual([]);
	});

	it('an already configured Project cannot be chosen again', async () => {
		await byTestId('project-add').click();
		await expect($('[data-testid="project-select"] option[value="PVT_sprint"]')).toBeDisabled();
		await expect($('[data-testid="project-select"] option[value="PVT_personal"]')).toBeEnabled();
		await byTestId('project-cancel').click();
		await expect(byTestId('project-select')).not.toBeExisting();
	});

	it('removing it stops following it, also after reloading', async () => {
		await byTestId('project-remove').click();
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await reloadApp();
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await expect(byTestId('project-config')).not.toBeExisting();
	});
});
