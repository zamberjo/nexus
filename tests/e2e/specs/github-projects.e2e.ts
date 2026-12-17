import { $, $$, expect } from '@wdio/globals';
import { archivedBoard, personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub, nonSyncRequestsSince, reloadApp } from '../support';

/**
 * Elegir un Project v2 y mapear sus Custom Fields desde Ajustes: UI → core →
 * Rust (token del llavero) → GitHub falso, y la configuración en SQLite.
 * Los tests van en orden y comparten app.
 */
describe('Projects v2 de GitHub desde Ajustes', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_projects', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.addProject(archivedBoard);
		await connectGitHub('ghp_e2e_projects');
	});

	it('recién conectada la cuenta no sigue ningún Project', async () => {
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await expect(byTestId('project-config')).not.toBeExisting();
	});

	it('ofrece los Projects abiertos del usuario y de sus organizaciones', async () => {
		await byTestId('project-add').click();
		const options = $$('[data-testid="project-select"] option');
		await expect(options).toBeElementsArrayOfSize(3);
		expect(await options.map((o) => o.getText())).toEqual(['Elige un Project…', 'acme#7 · Sprint board', 'octo-nexus#1 · Personal']);
		expect(fakeGitHub().requests.at(-1)).toMatchObject({ token: 'ghp_e2e_projects', operation: 'ViewerProjects' });
	});

	it('al elegir uno propone el mapeo por nombre y solo ofrece campos del tipo adecuado', async () => {
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		expect(await $$('[data-testid="field-status"] option').map((o) => o.getText())).toEqual(['Status (3 opciones)', 'Priority (1 opciones)']);
		expect(await $$('[data-testid="field-time-spent"] option').map((o) => o.getText())).toEqual(['No sincronizar', 'Estimate', 'Time Spent']);
	});

	it('por defecto importa solo las asignadas a mí y excluye la columna Done', async () => {
		await expect(byTestId('filter-only-mine')).toBeSelected();
		const excluded = $$('[data-testid="filter-exclude"]');
		expect(await excluded.map((c) => c.getValue())).toEqual(['opt_todo', 'opt_doing', 'opt_done']);
		expect(await excluded.map((c) => c.isSelected())).toEqual([false, false, true]);
	});

	it('guardar lo añade con las opciones de Status como columnas', async () => {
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

	it('el filtro de importación se puede cambiar después', async () => {
		await byTestId('filter-edit').click();
		await byTestId('filter-only-mine').click();
		await $('[data-testid="filter-exclude"][value="opt_todo"]').click();
		await byTestId('filter-save').click();
		await expect(byTestId('project-filter')).toHaveText('Importa las de cualquiera, salvo en Todo, Done');
	});

	it('la configuración sobrevive a recargar la app (solo se llama a GitHub para sincronizar)', async () => {
		const before = fakeGitHub().requests.length;
		await reloadApp();
		await expect(byTestId('project-name')).toHaveText('acme#7 · Sprint board');
		await expect(byTestId('project-columns-chips')).toBeDisplayed();
		expect(String(await byTestId('project-columns').getProperty('textContent'))).toBe('Todo · In Progress · Done');
		await expect(byTestId('project-filter')).toHaveText('Importa las de cualquiera, salvo en Todo, Done');
		expect(nonSyncRequestsSince(before)).toEqual([]);
	});

	it('un Project ya configurado no se puede volver a elegir', async () => {
		await byTestId('project-add').click();
		await expect($('[data-testid="project-select"] option[value="PVT_sprint"]')).toBeDisabled();
		await expect($('[data-testid="project-select"] option[value="PVT_personal"]')).toBeEnabled();
		await byTestId('project-cancel').click();
		await expect(byTestId('project-select')).not.toBeExisting();
	});

	it('quitarlo deja de seguirlo, también tras recargar', async () => {
		await byTestId('project-remove').click();
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await reloadApp();
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await expect(byTestId('project-config')).not.toBeExisting();
	});
});
