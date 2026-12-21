import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, openSettings, queryAppDatabase, reloadApp, textsOf, clickRowAction } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_7',
	content: {
		type: 'Issue',
		id: 'I_7',
		number: 7,
		title: 'Paginación por cursor',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		labels: [{ name: 'api', color: '0e8a16' }],
		comments: 2,
		pullRequests: [
			{ id: 'PR_8', number: 8, title: 'feat: cursor', repository: 'acme/api', state: 'OPEN', updatedAt: '2026-12-01T10:00:00Z', branch: 'feat/cursor', checks: { state: 'SUCCESS', passed: 3, total: 3 } }
		]
	},
	values: { PVTSSF_status: 'opt_doing', PVTF_estimate: 2 }
};

const densityOf = async (testId: string) => (await allByTestId(testId))[0]!.getAttribute('data-density');

async function storedPreferences(): Promise<Record<string, unknown>> {
	const rows = await queryAppDatabase(`SELECT value FROM app_settings WHERE key = 'ui.preferences'`);
	return JSON.parse(String(rows[0]?.['value'] ?? '{}')) as Record<string, unknown>;
}

/**
 * List density: compact (one line) or comfortable (two, with repo, labels, PR
 * and checks). Each list remembers its own; Settings sets it for all of them.
 */
describe('Compact and comfortable density', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_density', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_density');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await clickRowAction('task-plan');
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});

	it('it starts compact: one line, without the second line of details', async () => {
		expect(await densityOf('plan-row')).toBe('compact');
		await expect(byTestId('task-line2')).not.toBeExisting();
	});

	it('the Today toggle switches it to comfortable, with repo, label, PR with state, checks and captions', async () => {
		await byTestId('density-comfortable').click();
		await browser.waitUntil(async () => (await densityOf('plan-row')) === 'comfortable', { timeoutMsg: 'Today never turned comfortable' });
		const line2 = String(await byTestId('task-line2').getProperty('textContent'));
		expect(line2).toContain('acme/api#7');
		expect(await textsOf('label')).toEqual(['api']);
		expect(await textsOf('task-pr-state')).toEqual(['Abierta']);
		await expect(byTestId('checks')).toHaveText(expect.stringContaining('3/3'));
		await expect(byTestId('task-comments')).toHaveText('2');
		await expect(byTestId('task-tracked-label')).toHaveText('sin imputar');
		// Today only paints P0 or P1 priority; this issue has none.
		await expect(byTestId('priority-glyph')).not.toExist();
		expect((await storedPreferences())['viewDensities']).toEqual({ today: 'comfortable' });
	});

	it('the Inbox keeps its own: it stays compact, and V D toggles it', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(1);
		expect(await densityOf('inbox-row')).toBe('compact');
		// Since redesign 1.1 the compact row no longer shows the branch: just the PR with its checks icon.
		expect(await textsOf('task-pr')).toEqual([expect.stringContaining('#8')]);
		await expect(byTestId('branch')).not.toExist();
		await blur();
		await browser.keys(['v']);
		await browser.keys(['d']);
		await browser.waitUntil(async () => (await densityOf('inbox-row')) === 'comfortable', { timeoutMsg: 'V D never toggled the Bandeja' });
		await expect(byTestId('inbox-line2')).toBeDisplayed();
		await expect(byTestId('inbox-estimate')).toHaveText('2h');
		await expect(byTestId('inbox-tracked')).toHaveText('—');
		await blur();
		await browser.keys(['v']);
		await browser.keys(['d']);
		await browser.waitUntil(async () => (await densityOf('inbox-row')) === 'compact', { timeoutMsg: 'V D never toggled back' });
	});

	it('V D also toggles Today\'s, and it is remembered after a reload', async () => {
		await byTestId('nav-home').click();
		await appReady();
		expect(await densityOf('plan-row')).toBe('comfortable');
		await blur();
		await browser.keys(['v']);
		await browser.keys(['d']);
		await browser.waitUntil(async () => (await densityOf('plan-row')) === 'compact', { timeoutMsg: 'V D never toggled Today' });
		await blur();
		await browser.keys(['v']);
		await browser.keys(['d']);
		await browser.waitUntil(async () => (await densityOf('plan-row')) === 'comfortable');
		await reloadApp();
		await appReady();
		await browser.waitUntil(async () => (await densityOf('plan-row')) === 'comfortable', { timeoutMsg: 'the density was not remembered' });
	});

	it('in Settings, without per-view memory, the chosen card applies to every list', async () => {
		await openSettings();
		await expect(byTestId('density-card-compact')).toHaveAttribute('data-chosen', 'true');
		await expect(byTestId('density-reset')).toBeEnabled();
		await byTestId('density-per-view').click();
		await expect(byTestId('density-per-view')).toHaveAttribute('aria-checked', 'false');
		await byTestId('density-card-comfortable').click();
		await expect(byTestId('density-card-comfortable')).toHaveAttribute('data-chosen', 'true');
		await expect(byTestId('density-reset')).toBeDisabled();
		const stored = await storedPreferences();
		expect([stored['density'], stored['densityPerView'], stored['viewDensities']]).toEqual(['comfortable', false, {}]);
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(1);
		await browser.waitUntil(async () => (await densityOf('inbox-row')) === 'comfortable', { timeoutMsg: 'the Bandeja did not follow the global density' });
		// Without per-view memory, changing it from one list changes it for all.
		await byTestId('density-compact').click();
		await byTestId('nav-home').click();
		await appReady();
		await browser.waitUntil(async () => (await densityOf('plan-row')) === 'compact', { timeoutMsg: 'Today did not follow the global change' });
	});
});
