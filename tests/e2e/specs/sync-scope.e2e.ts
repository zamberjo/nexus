import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem, FakeSearchItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, desktopNotifications, fakeGitHub, openSettings, reloadApp, textsOf } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const issue = (n: number, title: string, repository: string): FakeProjectItem => ({ id: `PVTI_${n}`, content: { type: 'Issue', id: `I_${n}`, number: n, title, repository, assignees: ['octo-nexus'] }, values: { PVTSSF_status: 'opt_todo' } });
const review = (n: number, title: string, repository: string): FakeSearchItem => ({ type: 'PullRequest', id: `PR_${n}`, number: n, title, repository, author: 'renovate', updatedAt: ago(5), reviewRequests: [{ login: 'octo-nexus' }] });

const entries = () => browser.execute(() => [...document.querySelectorAll('[data-testid="scope-entry"]')].map((e) => e.getAttribute('data-entry')));
const until = async (read: () => Promise<unknown>, expected: unknown, what: string) => {
	let last: unknown;
	await browser.waitUntil(async () => JSON.stringify((last = await read())) === JSON.stringify(expected), { timeoutMsg: `${what} was never ${JSON.stringify(expected)}` }).catch((e: Error) => { throw new Error(`${e.message}: ${JSON.stringify(last)}`); });
};
const inboxKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"]')].map((r) => r.getAttribute('data-key')).sort());

async function scope(...wanted: string[]) {
	await openSettings('cuenta');
	await expect(byTestId('scope-settings')).toBeDisplayed();
	for (const old of await entries()) await browser.$(`[data-testid="scope-entry"][data-entry="${old}"] [data-testid="scope-remove"]`).click();
	for (const entry of wanted) {
		const offered = browser.$(`[data-testid="scope-suggestion"][data-owner="${entry}"]`);
		if (await offered.isExisting()) await offered.click();
		else {
			await byTestId('scope-new').setValue(entry);
			await byTestId('scope-add').click();
		}
	}
	await until(entries, wanted, 'the list');
	await byTestId('scope-save').click();
	await expect(byTestId('scope-saved')).toBeDisplayed();
}
async function open(screen: '1' | '4') {
	await blur();
	await browser.keys([KEY.alt, screen]);
}

/** The same account at work (acme and OCA) and at home (OCA and the user's own). */
describe('What to bring from GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_scope', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Facturas', 'acme/api'));
		github.addItem('PVT_sprint', issue(2, 'Migrar módulo', 'OCA/web'));
		github.addItem('PVT_sprint', issue(3, 'Mi juguete', 'octo-nexus/side'));
		github.searches.push({ match: 'review-requested:@me', items: [review(10, 'Módulo de ventas', 'OCA/web'), review(11, 'chore: update deps', 'octo-nexus/side'), review(12, 'Cobros', 'acme/api')] });
		await appReady();
		await connectGitHub('ghp_e2e_scope');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('3 nuevas'));
		await open('4');
		await until(inboxKeys, ['OCA/web#10', 'acme/api#12', 'octo-nexus/side#11'], 'the Inbox');
	});

	it('at work: nothing from side projects, in the Inbox or among the tasks', async () => {
		await scope('acme', 'OCA');
		await open('4');
		await until(inboxKeys, ['OCA/web#10', 'acme/api#12'], 'the Inbox');
		await open('1');
		await until(async () => (await textsOf('task-title')).sort(), ['Facturas', 'Migrar módulo'], 'the tasks');
	});

	it('at home: nothing from work; what comes back is not announced, and it is remembered', async () => {
		await scope('OCA', 'octo-nexus');
		await open('1');
		await until(async () => (await textsOf('task-title')).sort(), ['Mi juguete', 'Migrar módulo'], 'the tasks');
		await reloadApp();
		// A shortcut sent while the app starts is lost.
		await appReady();
		await open('4');
		await until(inboxKeys, ['OCA/web#10', 'octo-nexus/side#11'], 'the Inbox');
		expect(desktopNotifications()).toEqual([]);
		await openSettings('cuenta');
		await until(entries, ['OCA', 'octo-nexus'], 'the list');
	});

	it('something that is not an organization or a repository is not added, and with no entries everything comes back', async () => {
		await byTestId('scope-new').setValue('dos palabras');
		await byTestId('scope-add').click();
		await expect(byTestId('scope-error')).toHaveText(expect.stringContaining('dos palabras'));
		await scope();
		await expect(byTestId('scope-everything')).toBeDisplayed();
		await open('1');
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});
});
