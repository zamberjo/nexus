import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { appReady, byTestId, connectGitHub, fakeGitHub, openSettings, reloadApp, textsOf } from '../support';

const issue = (number: number, title: string, status: string, estimate: number | null): FakeProjectItem => ({
	id: `PVTI_${number}`,
	content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: status, ...(estimate === null ? {} : { PVTF_estimate: estimate }) }
});
const rule = (column: string, value: string) => browser.$(`[data-testid="schedule-column"][data-column="${column}"] [data-testid="schedule-rule"][data-rule="${value}"]`);
const columns = () => browser.execute(() => [...document.querySelectorAll('[data-testid="schedule-column"]')].map((c) => `${c.getAttribute('data-column')} ${c.getAttribute('data-rule')}`));
const waitColumns = (expected: string[]) =>
	browser.waitUntil(async () => JSON.stringify(await columns()) === JSON.stringify(expected), { timeoutMsg: `the columns never were ${expected.join(', ')}` });

async function proposedTitles(): Promise<(string | undefined)[]> {
	await byTestId('nav-home').click();
	await appReady();
	await byTestId('plan-propose').click();
	await expect(byTestId('plan-proposal')).toBeDisplayed();
	return (await textsOf('proposal-item')).map((text) => /En marcha|Por hacer|Sin estimar/.exec(text)?.[0]);
}

describe('Rules of the plan proposal', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_rules', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Por hacer', 'opt_todo', 1));
		github.addItem('PVT_sprint', issue(2, 'En marcha', 'opt_doing', 1));
		github.addItem('PVT_sprint', issue(3, 'Sin estimar', 'opt_todo', null));
		await appReady();
		await connectGitHub('ghp_e2e_rules');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('3 nuevas'));
	});

	it('by default, In Progress goes first, Done never does and unestimated tasks are left out', async () => {
		await openSettings('preferencias');
		await waitColumns(['In Progress first', 'Todo first', 'Done never']);
		expect(await proposedTitles()).toEqual(['En marcha', 'Por hacer']);
	});

	it('changing them changes the proposal, and they are remembered', async () => {
		await openSettings('preferencias');
		await rule('In Progress', 'never').click();
		await expect(byTestId('schedule-rules-saved')).toBeDisplayed();
		await byTestId('schedule-unestimated').click();
		await expect(byTestId('schedule-fallback')).toHaveValue('1h');
		await expect(byTestId('schedule-unestimated')).toBeSelected();
		await reloadApp();
		await waitColumns(['Todo first', 'In Progress never', 'Done never']);
		await expect(byTestId('schedule-unestimated')).toBeSelected();
		expect(await proposedTitles()).toEqual(['Por hacer', 'Sin estimar']);
	});
});
