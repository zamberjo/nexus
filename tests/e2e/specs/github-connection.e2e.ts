import { $, browser, expect } from '@wdio/globals';
import { byTestId, fakeGitHub, nonSyncRequestsSince, openSettings, reloadApp } from '../support';

/**
 * Connecting GitHub end to end: settings screen → core → real keychain
 * (gnome-keyring) → Rust → fake GitHub. The tests run in order and share the app.
 */
describe('GitHub connection from Settings', () => {
	before(async () => {
		fakeGitHub().acceptToken('ghp_e2e_valid', { login: 'octo-nexus', name: 'Octo Nexus' });
		await openSettings('cuenta');
	});

	it('asks for a token when no account is connected', async () => {
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await expect(byTestId('github-account')).not.toBeExisting();
	});

	it('a token GitHub rejects shows the error and does not connect', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_wrong');
		await byTestId('github-connect').click();
		await expect(byTestId('github-error')).toHaveText(expect.stringContaining('GitHub ha rechazado el token'));
		await expect(byTestId('github-token-input')).toBeDisplayed();
		expect(fakeGitHub().requests.at(-1)).toMatchObject({ token: 'ghp_e2e_wrong', operation: 'Viewer' });
	});

	it('a valid token connects the account and Rust sends it from the keychain', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_valid');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toHaveText('Conectado como @octo-nexus (Octo Nexus)');
		await expect(byTestId('github-error')).not.toBeExisting();
		expect(fakeGitHub().requests).toContainEqual(expect.objectContaining({ token: 'ghp_e2e_valid', operation: 'Viewer' }));
	});

	it('the connection survives reloading the app (keychain + SQLite, without calling GitHub)', async () => {
		const before = fakeGitHub().requests.length;
		await reloadApp();
		await expect(byTestId('github-account')).toHaveText('Conectado como @octo-nexus (Octo Nexus)');
		// Sync and the Inbox refresh on their own at start-up.
		expect(nonSyncRequestsSince(before)).toEqual([]);
	});

	it('disconnecting asks for a token again, also after reloading', async () => {
		await byTestId('github-disconnect').click();
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await reloadApp();
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await expect($('[data-testid="github-account"]')).not.toBeExisting();
		expect(await browser.getUrl()).toContain('/settings');
	});
});
