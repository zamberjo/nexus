import { browser, expect } from '@wdio/globals';
import type { FakeSearchItem } from '../../support/fake-github';
import { KEY, appReady, blur, byTestId, clickNotification, connectGitHub, desktopNotifications, fakeGitHub, openSettings, reloadApp, traySnapshot } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const review = (number: number, title: string): FakeSearchItem => ({ type: 'PullRequest', id: `PR_${number}`, number, title, repository: 'acme/web', author: 'asantos', updatedAt: ago(1), reviewRequests: [{ login: 'octo-nexus' }] });
const notified = (count: number) => browser.waitUntil(() => desktopNotifications().length === count, { timeoutMsg: `there were never ${count} notifications` });

describe('Desktop notifications of the GitHub Inbox', () => {
	const reviews: FakeSearchItem[] = [review(1, 'Ya estaba')];

	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_notify', { login: 'octo-nexus', name: null });
		github.searches.push({ match: 'review-requested:@me', items: reviews });
		await appReady();
		await connectGitHub('ghp_e2e_notify');
		await blur();
		await browser.keys([KEY.alt, '4']);
		await expect(byTestId('gh-row')).toBeDisplayed();
	});

	it('what was there on the first download is not announced, and the tray counts it', async () => {
		await browser.waitUntil(async () => (await traySnapshot()).title === '@1', { timeoutMsg: 'the tray never showed the urgent item' });
		expect((await traySnapshot()).entries.map((e) => e.label)).toContain('Inbox: 1 urgente');
		expect(desktopNotifications()).toEqual([]);
	});

	it('a new review request is announced once, with who and what', async () => {
		reviews.push(review(2, 'Exporta <b>CSV</b>'));
		await blur();
		await browser.keys([KEY.alt, '1']);
		await reloadApp();
		await notified(1);
		expect(desktopNotifications()).toEqual([['@asantos te pidió revisar esta PR', 'acme/web#2 · Exporta <b>CSV</b>']]);
		// Whatever the Inbox was filtered by, the click shows what was announced.
		await browser.keys([KEY.alt, '4']);
		await expect(byTestId('gh-list')).toBeDisplayed();
		await byTestId('gh-search').setValue('nada');
		await expect(byTestId('gh-row')).not.toBeExisting();
		await clickNotification();
		await expect(byTestId('gh-drawer')).toHaveAttribute('data-key', 'acme/web#2');
		await byTestId('gh-drawer-close').click();
		await expect(byTestId('gh-search')).toHaveValue('');
		await browser.waitUntil(async () => (await traySnapshot()).title === '@1', { timeoutMsg: 'opening it did not mark it read' });
		await blur();
		await browser.keys([KEY.alt, '1']);
		await reloadApp();
		await appReady();
		await browser.waitUntil(async () => (await traySnapshot()).title === '@1');
		await browser.pause(1_000);
		expect(desktopNotifications()).toHaveLength(1);
	});

	it('several at once share a notification, and the tray opens the Inbox', async () => {
		reviews.push(review(3, 'Tres'), review(4, 'Cuatro'));
		await reloadApp();
		await notified(2);
		expect(desktopNotifications().at(-1)![0]).toBe('2 cosas nuevas te esperan en el Inbox');
		await clickNotification();
		await expect(byTestId('gh-list')).toBeDisplayed();
	});

	it('with the preference off nothing is announced', async () => {
		await openSettings('inbox');
		await byTestId('pref-notify-urgent').click();
		await expect(byTestId('pref-notify-urgent')).not.toBeSelected();
		reviews.push(review(5, 'Cinco'));
		await reloadApp();
		await browser.waitUntil(async () => (await traySnapshot()).title === '@4', { timeoutMsg: 'the refresh never arrived' });
		await browser.pause(500);
		expect(desktopNotifications()).toHaveLength(2);
	});
});
