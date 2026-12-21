import { $$, expect } from '@wdio/globals';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub } from '../support';

/**
 * Adding a Project by pasting its URL. The organization is not in the list
 * (a fine-grained token owned by the organization), but its Project can be
 * requested directly.
 */
describe('Adding a Project v2 by its URL', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_org_token', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.hideOrganization('acme');
		await connectGitHub('ghp_e2e_org_token');
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
	});

	it('a URL that is not a Project is rejected without calling GitHub', async () => {
		const before = fakeGitHub().requests.length;
		await byTestId('project-url-input').setValue('https://github.com/acme/api/issues/7');
		await byTestId('project-url-find').click();
		await expect(byTestId('projects-error')).toHaveText(expect.stringContaining('projectUrl'));
		expect(fakeGitHub().requests.length).toBe(before);
	});

	it('a Project that does not exist says it cannot be found', async () => {
		await byTestId('project-url-input').setValue('https://github.com/orgs/acme/projects/99');
		await byTestId('project-url-find').click();
		await expect(byTestId('projects-error')).toHaveText(expect.stringContaining('No se encuentra'));
	});

	it('the URL of a filtered view finds the Project, selects it and proposes the mapping', async () => {
		await byTestId('project-url-input').setValue('https://github.com/orgs/acme/projects/7/views/2?filterQuery=assignee%3Aocto-nexus+-status%3ADone');
		await byTestId('project-url-find').click();
		await expect(byTestId('project-select')).toHaveValue('PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await expect(byTestId('projects-error')).not.toBeExisting();
		await expect(byTestId('project-url-input')).toHaveValue('');
		expect(fakeGitHub().requests.map((r) => r.operation).slice(-2)).toEqual(['OrganizationProject', 'ProjectFields']);
	});

	it('and it is saved like any other', async () => {
		await byTestId('project-save').click();
		await expect(byTestId('project-name')).toHaveText('acme#7 · Sprint board');
		await expect(byTestId('project-columns-chips')).toBeDisplayed();
		expect(String(await byTestId('project-columns').getProperty('textContent'))).toBe('Todo · In Progress · Done');
	});
});
