import { $$, expect } from '@wdio/globals';
import { personalBoard, sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub } from '../support';

/**
 * A token without access to an organization's Projects (typical of a
 * fine-grained PAT): GitHub answers with partial data and a FORBIDDEN error.
 * The app lists what it can read and says which organization is missing.
 */
describe('Projects v2 with a token without access to an organization', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_limited', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addProject(personalBoard);
		github.forbidProjectsOf('acme');
		await connectGitHub('ghp_e2e_limited');
	});

	it('lists the accessible Projects and warns about the organization it cannot read', async () => {
		await byTestId('project-add').click();
		const options = $$('[data-testid="project-select"] option');
		await expect(options).toBeElementsArrayOfSize(2);
		expect(await options.map((o) => o.getText())).toEqual(['Elige un Project…', 'octo-nexus#1 · Personal']);
		await expect(byTestId('projects-inaccessible')).toHaveText(expect.stringContaining('@acme'));
		await expect(byTestId('projects-error')).not.toBeExisting();
	});

	it('the accessible Project can be added', async () => {
		await byTestId('project-select').selectByAttribute('value', 'PVT_personal');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_personal_status');
		await byTestId('project-save').click();
		await expect(byTestId('project-name')).toHaveText('octo-nexus#1 · Personal');
	});
});
