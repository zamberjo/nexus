import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number, title: string, status: string): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: status }
	};
}

/**
 * Cambiar el filtro de importación de un Project se aplica en el momento: las
 * tareas de una columna que pasa a excluirse desaparecen sin esperar a
 * sincronizar (aquí GitHub no responde, así que solo puede ser local).
 */
describe('Aplicar al momento el filtro de importación', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_filter', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'En Todo', 'opt_todo'));
		github.addItem('PVT_sprint', issue(2, 'En curso', 'opt_doing'));
		await appReady();
		await connectGitHub('ghp_e2e_filter');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
	});

	it('excluir Todo quita sus tareas de Hoy aunque GitHub no responda', async () => {
		// A partir de aquí GitHub limita las peticiones: la sincronización que sigue al cambio falla.
		fakeGitHub().rateLimitResetEpochSeconds = Math.floor(Date.now() / 1000) + 3600;
		await byTestId('filter-edit').click();
		await browser.$('[data-testid="filter-exclude"][value="opt_todo"]').click();
		await byTestId('filter-save').click();
		await expect(byTestId('project-filter')).toHaveText('Importa las asignadas a mí, salvo en Todo, Done');

		await byTestId('nav-home').click();
		await appReady();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['En curso']);
	});
});
