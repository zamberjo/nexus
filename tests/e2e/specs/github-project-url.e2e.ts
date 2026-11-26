import { $$, expect } from '@wdio/globals';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, fakeGitHub } from '../support';

/**
 * Añadir un Project pegando su URL. La organización no sale en la lista
 * (token de grano fino cuyo dueño es la organización), pero su Project se
 * puede pedir directamente.
 */
describe('Añadir un Project v2 por su URL', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_org_token', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.hideOrganization('acme');
		await byTestId('nav-settings').click();
		await byTestId('github-token-input').setValue('ghp_e2e_org_token');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toBeDisplayed();
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
	});

	it('una URL que no es de un Project se rechaza sin llamar a GitHub', async () => {
		const before = fakeGitHub().requests.length;
		await byTestId('project-url-input').setValue('https://github.com/acme/api/issues/7');
		await byTestId('project-url-find').click();
		await expect(byTestId('projects-error')).toHaveText(expect.stringContaining('projectUrl'));
		expect(fakeGitHub().requests.length).toBe(before);
	});

	it('un Project que no existe dice que no se encuentra', async () => {
		await byTestId('project-url-input').setValue('https://github.com/orgs/acme/projects/99');
		await byTestId('project-url-find').click();
		await expect(byTestId('projects-error')).toHaveText(expect.stringContaining('No se encuentra'));
	});

	it('la URL de una vista filtrada encuentra el Project, lo selecciona y propone el mapeo', async () => {
		await byTestId('project-url-input').setValue('https://github.com/orgs/acme/projects/7/views/2?filterQuery=assignee%3Aocto-nexus+-status%3ADone');
		await byTestId('project-url-find').click();
		await expect(byTestId('project-select')).toHaveValue('PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await expect(byTestId('projects-error')).not.toBeExisting();
		await expect(byTestId('project-url-input')).toHaveValue('');
		expect(fakeGitHub().requests.map((r) => r.operation).slice(-2)).toEqual(['OrganizationProject', 'ProjectFields']);
	});

	it('y se guarda como cualquier otro', async () => {
		await byTestId('project-save').click();
		await expect(byTestId('project-name')).toHaveText('acme#7 · Sprint board');
		await expect(byTestId('project-columns')).toHaveText('Todo · In Progress · Done');
	});
});
