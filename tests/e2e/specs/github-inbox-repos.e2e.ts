import { browser, expect } from '@wdio/globals';
import type { FakeSearchItem } from '../../support/fake-github';
import { KEY, appReady, blur, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const review = (repository: string, number: number, minutes: number): FakeSearchItem => ({
	type: 'PullRequest',
	id: `PR_${number}`,
	number,
	title: `PR ${number}`,
	repository,
	author: 'asantos',
	updatedAt: ago(minutes),
	reviewRequests: [{ login: 'octo-nexus' }]
});
const own: FakeSearchItem = { type: 'PullRequest', id: 'PR_9', number: 9, title: 'Mi borrador', repository: 'acme/web', updatedAt: ago(1), isDraft: true };

const rowKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"]')].map((r) => r.getAttribute('data-key') ?? ''));
const unreadKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"][data-unread="true"]')].map((r) => r.getAttribute('data-key') ?? ''));
const selectedKey = () => browser.execute(() => document.querySelector('[data-testid="gh-row"][data-selected="true"]')?.getAttribute('data-key') ?? null);
/** Selects a row from the keyboard: clicking it would open its detail and mark it read. */
async function focusRow(key: string) {
	await blur();
	await browser.waitUntil(
		async () => {
			const keys = await rowKeys();
			const offset = keys.indexOf(key) - keys.indexOf((await selectedKey()) ?? '');
			if (offset === 0) return true;
			await browser.keys(offset > 0 ? 'j' : 'k');
			return false;
		},
		{ interval: 100, timeoutMsg: `${key} was never selected` }
	);
}
const inRepo = (group: string, repo: string, testId: string) => browser.$(`[data-testid="gh-group"][data-group="${group}"] [data-testid="gh-repo-group"][data-repo="${repo}"] [data-testid="${testId}"]`);

describe('GitHub Inbox: each group split by repository', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox_repos', { login: 'octo-nexus', name: null });
		github.searches.push(
			{ match: 'review-requested:@me', items: [review('acme/web', 1, 5), review('acme/api', 2, 10), review('acme/web', 3, 20), review('acme/api', 4, 30)] },
			{ match: 'author:@me', items: [own] }
		);
		await appReady();
		await connectGitHub('ghp_e2e_inbox_repos');
		await blur();
		await browser.keys([KEY.alt, '4']);
		await browser.waitUntil(async () => (await rowKeys()).length === 5, { timeoutMsg: 'the GitHub inbox never loaded' });
	});

	it('shows the repositories inside each group, sorted by name', async () => {
		expect(await textsOf('gh-repo-group-title')).toEqual(['acme/api', 'acme/web', 'acme/web']);
		expect(await textsOf('gh-repo-group-count')).toEqual(['2', '2', '1']);
		expect(await rowKeys()).toEqual(['acme/api#2', 'acme/api#4', 'acme/web#1', 'acme/web#3', 'acme/web#9']);
	});

	it('«Marcar leídos» on a repository only reads what it has in that group, and Ctrl+Z undoes it', async () => {
		await inRepo('asks', 'acme/web', 'gh-repo-group-read').click();
		await browser.waitUntil(async () => (await unreadKeys()).length === 3, { timeoutMsg: 'the repository was not marked read' });
		expect(await unreadKeys()).toEqual(['acme/api#2', 'acme/api#4', 'acme/web#9']);
		await expect(inRepo('asks', 'acme/web', 'gh-repo-group-read')).not.toBeExisting();
		await blur();
		await browser.keys([KEY.ctrl, 'z']);
		await browser.waitUntil(async () => (await unreadKeys()).length === 5, { timeoutMsg: 'undo did not bring them back as unread' });
	});

	it('Shift+U reads the repository of the selected item, and the group button reads the rest', async () => {
		await browser.$('[data-testid="gh-row"][data-key="acme/web#1"]').waitForExist();
		await blur();
		await browser.keys('j');
		await browser.keys('j');
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/web#1', { timeoutMsg: 'j did not follow the order on screen' });
		await expect(inRepo('asks', 'acme/web', 'gh-repo-group-read')).toHaveText(expect.stringContaining('Shift'));
		await expect(inRepo('asks', 'acme/api', 'gh-repo-group-read')).not.toHaveText(expect.stringContaining('Shift'));
		await browser.keys([KEY.shift, 'U']);
		await browser.waitUntil(async () => (await unreadKeys()).length === 3, { timeoutMsg: 'Shift+U did not mark the repository read' });
		expect(await unreadKeys()).toEqual(['acme/api#2', 'acme/api#4', 'acme/web#9']);
		await browser.keys([KEY.shift, 'U']);
		await browser.waitUntil(async () => (await textsOf('toast')).some((t) => t.includes('No queda nada sin leer de acme/web')), { timeoutMsg: 'nothing said the repository was already read' });
		await browser.$('[data-testid="gh-group"][data-group="asks"] [data-testid="gh-group-read"]').click();
		await browser.waitUntil(async () => JSON.stringify(await unreadKeys()) === JSON.stringify(['acme/web#9']), { timeoutMsg: 'the group was not marked read' });
	});

	it('a folded repository hides its rows and j skips them', async () => {
		await inRepo('asks', 'acme/web', 'gh-repo-group-toggle').click();
		expect(await rowKeys()).toEqual(['acme/api#2', 'acme/api#4', 'acme/web#9']);
		await inRepo('asks', 'acme/web', 'gh-repo-group-toggle').click();
		expect(await rowKeys()).toHaveLength(5);
	});

	it('U toggles the selected item, and Alt+U reads its whole group', async () => {
		await focusRow('acme/api#2');
		await browser.keys('u');
		await browser.waitUntil(async () => (await unreadKeys()).includes('acme/api#2'), { timeoutMsg: 'U did not mark the item unread' });
		await browser.keys('j');
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#4');
		await browser.keys('u');
		await browser.waitUntil(async () => (await unreadKeys()).length === 3, { timeoutMsg: 'U did not mark the second item unread' });
		await browser.keys([KEY.alt, 'u']);
		await browser.waitUntil(async () => JSON.stringify(await unreadKeys()) === JSON.stringify(['acme/web#9']), { timeoutMsg: 'Alt+U did not read the group' });
	});

	it('E clears the item, Shift+E its repository and Alt+E its whole group', async () => {
		const waitRows = (keys: string[], timeoutMsg: string) => browser.waitUntil(async () => JSON.stringify(await rowKeys()) === JSON.stringify(keys), { timeoutMsg });
		await focusRow('acme/api#2');
		await browser.keys('e');
		await waitRows(['acme/api#4', 'acme/web#1', 'acme/web#3', 'acme/web#9'], 'E did not clear only the item');
		await browser.keys([KEY.ctrl, 'z']);
		await waitRows(['acme/api#2', 'acme/api#4', 'acme/web#1', 'acme/web#3', 'acme/web#9'], 'undo did not bring the item back');
		await focusRow('acme/api#2');
		await browser.keys([KEY.shift, 'E']);
		await waitRows(['acme/web#1', 'acme/web#3', 'acme/web#9'], 'Shift+E did not clear only the repository');
		await browser.keys([KEY.ctrl, 'z']);
		await waitRows(['acme/api#2', 'acme/api#4', 'acme/web#1', 'acme/web#3', 'acme/web#9'], 'undo did not bring the repository back');
		await focusRow('acme/api#2');
		await browser.keys([KEY.alt, 'e']);
		await waitRows(['acme/web#9'], 'Alt+E did not clear only the group');
	});

	it('«Hecho» does the same as Shift+E with the mouse', async () => {
		await inRepo('waiting', 'acme/web', 'gh-repo-group-done').click();
		await browser.waitUntil(async () => (await rowKeys()).length === 0, { timeoutMsg: 'the repository was not cleared' });
	});
});
