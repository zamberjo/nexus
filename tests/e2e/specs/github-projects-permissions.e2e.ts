import { $$, expect } from '@wdio/globals';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, fakeGitHub } from '../support';

/**
 * Token sin permiso para los Projects de una organización (típico de un PAT
 * de grano fino): GitHub responde con datos parciales y un error FORBIDDEN.
 * La app lista lo que sí puede leer y dice qué organización falta.
 */
describe('Projects v2 con un token sin acceso a una organización', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_limited', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.forbidProjectsOf('acme');
		await byTestId('nav-settings').click();
		await byTestId('github-token-input').setValue('ghp_e2e_limited');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toBeDisplayed();
	});

	it('lista los Projects accesibles y avisa de la organización que no puede leer', async () => {
		await byTestId('project-add').click();
		const options = $$('[data-testid="project-select"] option');
		await expect(options).toBeElementsArrayOfSize(2);
		expect(await options.map((o) => o.getText())).toEqual(['Elige un Project…', 'octo-nexus#1 · Personal']);
		await expect(byTestId('projects-inaccessible')).toHaveText(expect.stringContaining('@acme'));
		await expect(byTestId('projects-error')).not.toBeExisting();
	});

	it('el Project accesible se puede añadir', async () => {
		await byTestId('project-select').selectByAttribute('value', 'PVT_personal');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_personal_status');
		await byTestId('project-save').click();
		await expect(byTestId('project-name')).toHaveText('octo-nexus#1 · Personal');
	});
});
