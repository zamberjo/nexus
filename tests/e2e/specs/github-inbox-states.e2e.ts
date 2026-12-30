import { browser, expect } from '@wdio/globals';
import type { FakeSearchItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, reloadApp } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const review: FakeSearchItem = { type: 'PullRequest', id: 'PR_1230', number: 1230, title: 'Resumen de facturas por cliente', repository: 'acme/web', author: 'asantos', updatedAt: ago(14), reviewRequests: [{ login: 'octo-nexus' }] };
const mention: FakeSearchItem = {
	type: 'Issue',
	id: 'I_398',
	number: 398,
	title: 'Migrar cola de webhooks',
	repository: 'acme/api',
	author: 'marta-r',
	updatedAt: ago(5),
	lastComment: { author: 'jlopez', createdAt: ago(5) }
};
const assigned: FakeSearchItem = { type: 'Issue', id: 'I_1236', number: 1236, title: 'Error 500 al exportar en Safari', repository: 'acme/api', author: 'asantos', updatedAt: ago(120), assignedBy: 'asantos' };

const rowKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"]')].map((r) => r.getAttribute('data-key') ?? ''));
const text = async (testId: string) => String(await byTestId(testId).getProperty('textContent')).trim();

/**
 * GitHub Inbox (redesign 1.1): with the panel open the list narrows (filters
 * as icons with a count, two-line rows), the per-repo filter, and «Estás al
 * día» with «Ver seguimiento» and «Ver pospuestos».
 */
describe('GitHub Inbox: open panel, repos, all caught up and snoozed', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox_states', { login: 'octo-nexus', name: null });
		github.searches.push({ match: 'review-requested:@me', items: [review] }, { match: 'mentions:@me', items: [mention] }, { match: 'assignee:@me', items: [assigned] });
		// A thread you follow that is in no other group: it goes to «Seguimiento».
		github.notifications.push({ id: '7001', reason: 'subscribed', unread: true, updatedAt: ago(30), subject: { title: 'Nodos GKE nuevos', type: 'Issue', repository: 'acme/infra', number: 77 } });
		await appReady();
		await connectGitHub('ghp_e2e_inbox_states');
		await blur();
		await browser.keys([KEY.alt, '4']);
		await browser.waitUntil(async () => (await rowKeys()).length === 4, { timeoutMsg: 'the GitHub inbox never loaded' });
	});

	it('R and the button download the Inbox again', async () => {
		const added: FakeSearchItem = { ...review, id: 'PR_9001', number: 9001, title: 'Recién pedida', updatedAt: ago(0) };
		const items = fakeGitHub().searches[0]!.items;
		await expect(byTestId('gh-refreshed-at')).toHaveText(expect.stringMatching(/^\d{1,2}:\d{2}$/));
		items.push(added);
		await blur();
		await browser.keys('r');
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/web#9001'), { timeoutMsg: 'R did not refresh the Inbox' });
		items.splice(items.indexOf(added), 1);
		await byTestId('gh-refresh').click();
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/web#9001'), { timeoutMsg: 'the button did not refresh the Inbox' });
	});

	it('with the panel open, filters become icons with a count and rows become two lines of 52 px', async () => {
		expect(await text('gh-configure')).toBe('Configurar qué seguir');
		expect(await (await allByTestId('gh-row'))[0]!.getSize('height')).toBeGreaterThan(54);
		await blur();
		await browser.keys(KEY.enter);
		await expect(byTestId('gh-drawer')).toBeDisplayed();
		await browser.waitUntil(async () => browser.execute(() => document.querySelector('[data-testid="gh-row"]')?.getAttribute('data-narrow') === 'true'), { timeoutMsg: 'the rows never narrowed' });
		expect(await (await allByTestId('gh-row'))[0]!.getSize('height')).toBe(52);
		// Filters move their name to the tooltip and show the icon and the count.
		expect(await text('gh-configure')).toBe('');
		const filters = await browser.execute(() => [...document.querySelectorAll('[data-testid="gh-filter"]')].map((f) => f.textContent?.trim() ?? ''));
		expect(filters).toEqual(['3', '0', '0', '1']);
		await expect(byTestId('gh-search')).not.toExist();
		await blur();
		await browser.keys('/');
		await expect(byTestId('gh-search')).toBeFocused();
		await blur();
		await browser.keys(KEY.escape);
		await expect(byTestId('gh-drawer')).not.toExist();
		expect(await text('gh-configure')).toBe('Configurar qué seguir');
		await expect(byTestId('gh-search')).toBeDisplayed();
	});

	it('the repository filter leaves only that repo, with its count, and «Todos» clears it', async () => {
		await byTestId('gh-repo').click();
		await expect(byTestId('gh-repo-menu')).toBeDisplayed();
		const options = await browser.execute(() => [...document.querySelectorAll('[data-testid="gh-repo-option"]')].map((o) => o.getAttribute('data-repo') ?? ''));
		expect(options).toEqual(['', 'acme/api', 'acme/infra', 'acme/web']);
		await browser.$('[data-testid="gh-repo-option"][data-repo="acme/api"]').click();
		await browser.waitUntil(async () => (await rowKeys()).every((k) => k.startsWith('acme/api#')), { timeoutMsg: 'the repo filter did not apply' });
		expect(await rowKeys()).toHaveLength(2);
		expect(await text('gh-repo')).toBe('Repo: acme/api');
		expect(new URL(await browser.getUrl()).searchParams.get('repo')).toBe('acme/api');
		await byTestId('gh-repo').click();
		await browser.$('[data-testid="gh-repo-option"][data-repo=""]').click();
		await browser.waitUntil(async () => (await rowKeys()).length === 4, { timeoutMsg: '«Todos» did not clear the filter' });
	});

	it('with nothing needing action, the all-caught-up state shows following and snoozed items, and a snoozed one comes back', async () => {
		// Snooze the first one (2: tomorrow, or Monday on a Friday) and mark the other two that need action as done.
		const snoozed = (await rowKeys())[0]!;
		await blur();
		await browser.keys('s');
		await expect(byTestId('gh-snooze-menu')).toBeDisplayed();
		await browser.keys('2');
		await browser.waitUntil(async () => !(await rowKeys()).includes(snoozed), { timeoutMsg: 'the item was not snoozed' });
		for (const left of [2, 1]) {
			await blur();
			await browser.keys('e');
			await browser.waitUntil(async () => (await rowKeys()).filter((k) => !k.startsWith('acme/infra')).length === left - 1, { timeoutMsg: 'e did not mark it as done' });
		}
		await expect(byTestId('gh-empty')).toBeDisplayed();
		await expect(byTestId('gh-see-following')).toHaveText(expect.stringContaining('1'));
		await expect(byTestId('gh-snoozed-note')).toHaveText(expect.stringMatching(/1 pospuesto vuelve .+ a las 09:00/));

		await byTestId('gh-see-following').click();
		await browser.waitUntil(async () => JSON.stringify(await rowKeys()) === JSON.stringify(['acme/infra#77']), { timeoutMsg: '«Ver seguimiento» did not show the followed thread' });
		await blur();
		await browser.keys('4');
		await expect(byTestId('gh-empty')).toBeDisplayed();

		await byTestId('gh-see-snoozed').click();
		await expect(byTestId('gh-snoozed-row')).toHaveAttribute('data-key', snoozed);
		await expect(byTestId('gh-snoozed-until')).toHaveText(expect.stringMatching(/^Vuelve .+ a las 09:00$/));
		await byTestId('gh-unsnooze').click();
		await expect(byTestId('gh-snoozed-empty')).toBeDisplayed();
		await byTestId('gh-snoozed-back').click();
		await browser.waitUntil(async () => (await rowKeys()).includes(snoozed), { timeoutMsg: 'the unsnoozed item did not come back' });
		await expect(byTestId('gh-empty')).not.toExist();
	});

	it('what you did yourself is not news: a self-assigned issue stays out until someone comments, and your comment leaves the item read', async () => {
		const own: FakeSearchItem = { type: 'Issue', id: 'I_50', number: 50, title: 'Me la asigno yo', repository: 'acme/api', updatedAt: ago(20), assignedBy: 'octo-nexus', assignedAt: ago(20) };
		const answered: FakeSearchItem = { ...mention, id: 'I_51', number: 51, title: 'Ya he contestado', updatedAt: ago(3), lastComment: { author: 'octo-nexus', createdAt: ago(3) } };
		const [, mentions, assignments] = fakeGitHub().searches;
		mentions!.items.push(answered);
		assignments!.items.push(own);
		await reloadApp();
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/api#51'), { timeout: 15_000, timeoutMsg: 'the refresh never arrived' });
		await expect(browser.$('[data-testid="gh-row"][data-key="acme/api#51"]')).toHaveAttribute('data-unread', 'false');
		expect(await rowKeys()).not.toContain('acme/api#50');

		assignments!.items.splice(assignments!.items.indexOf(own), 1, { ...own, updatedAt: ago(1), lastComment: { author: 'jlopez', createdAt: ago(1) } });
		await reloadApp();
		const row = browser.$('[data-testid="gh-row"][data-key="acme/api#50"]');
		await expect(row).toBeDisplayed({ wait: 15_000 });
		await expect(row).toHaveAttribute('data-unread', 'true');
		await expect(row.$('[data-testid="gh-reason"]')).toHaveText('Comentario nuevo');
	});

	it("«Ocultar los borradores de otras personas» takes them out of the Inbox and turning it off brings them back", async () => {
		const draft: FakeSearchItem = { ...review, id: 'PR_1300', number: 1300, title: 'Borrador de otra persona', isDraft: true };
		const own: FakeSearchItem = { type: 'PullRequest', id: 'PR_1301', number: 1301, title: 'Mi borrador', repository: 'acme/web', updatedAt: ago(1), isDraft: true };
		fakeGitHub().searches[0]!.items.push(draft);
		fakeGitHub().searches.push({ match: 'author:@me', items: [own] });
		await reloadApp();
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/web#1300'), { timeout: 15_000, timeoutMsg: 'the draft never arrived' });

		const toggleDrafts = async () => {
			await byTestId('gh-configure').click();
			await byTestId('pref-hide-others-drafts').click();
		};
		const openInbox = async () => {
			await blur();
			await browser.keys([KEY.alt, '4']);
			await browser.waitUntil(async () => (await rowKeys()).length > 0, { timeoutMsg: 'the Inbox never showed' });
		};
		await toggleDrafts();
		await expect(byTestId('pref-hide-others-drafts')).toBeSelected();
		await openInbox();
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/web#1300'), { timeoutMsg: 'the draft was not hidden' });
		expect(await rowKeys()).toContain('acme/web#1301');

		await toggleDrafts();
		await openInbox();
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/web#1300'), { timeoutMsg: 'the draft did not come back' });
	});
});
