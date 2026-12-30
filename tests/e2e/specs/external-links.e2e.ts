import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { appReady, byTestId, connectGitHub, fakeGitHub, openedInBrowser } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_42',
	content: {
		type: 'Issue',
		id: 'I_42',
		number: 42,
		title: 'Migrar usuarios',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		bodyHtml: '<p><a href="https://github.com/acme/api/pull/9">la PR</a>, <a href="https://docs.example.com/guide?a=1&amp;b=2#x">la guía</a> y <a href="https://example.com/no"><code>otra</code></a></p>'
	},
	values: { PVTSSF_status: 'opt_todo' }
};

const link = (text: string) => byTestId('detail-description').$(`a=${text}`);
const opened = (url: string) => browser.waitUntil(() => openedInBrowser().filter((u) => u === url).length === 1, { timeoutMsg: `${url} was not opened once: ${openedInBrowser().join(' ')}` });
const stillInTheApp = async () => {
	await browser.pause(500);
	await expect(byTestId('detail-title')).toHaveText('Migrar usuarios');
	expect(await browser.getWindowHandles()).toHaveLength(1);
};

/** Links in text written on GitHub leave the app for the system browser, however they are followed. */
describe('Links of an issue description', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_links', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_links');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-title').click();
		await expect(byTestId('detail-description')).toBeDisplayed();
	});

	it('a click opens any site in the browser, not only GitHub', async () => {
		await link('la guía').click();
		await opened('https://docs.example.com/guide?a=1&b=2#x');
		await stillInTheApp();
	});

	it('a middle click opens it in the browser too', async () => {
		await link('la PR').click({ button: 'middle' });
		await opened('https://github.com/acme/api/pull/9');
		await stillInTheApp();
	});

	it('anything else that would take the window to another site ends in the browser', async () => {
		await browser.execute(() => {
			location.href = 'https://example.com/navigated';
		});
		await opened('https://example.com/navigated');
		await stillInTheApp();
	});
});
