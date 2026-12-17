import { $, browser, expect } from '@wdio/globals';
import { byTestId, fakeGitHub, openSettings, reloadApp } from '../support';

/**
 * Conectar GitHub de punta a punta: pantalla de ajustes → core → llavero real
 * (gnome-keyring) → Rust → GitHub falso. Los tests van en orden y comparten app.
 */
describe('Conexión con GitHub desde Ajustes', () => {
	before(async () => {
		fakeGitHub().acceptToken('ghp_e2e_valid', { login: 'octo-nexus', name: 'Octo Nexus' });
		await openSettings('cuenta');
	});

	it('sin cuenta conectada pide un token', async () => {
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await expect(byTestId('github-account')).not.toBeExisting();
	});

	it('un token que GitHub rechaza muestra el error y no conecta', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_wrong');
		await byTestId('github-connect').click();
		await expect(byTestId('github-error')).toHaveText(expect.stringContaining('GitHub ha rechazado el token'));
		await expect(byTestId('github-token-input')).toBeDisplayed();
		expect(fakeGitHub().requests.at(-1)).toMatchObject({ token: 'ghp_e2e_wrong', operation: 'Viewer' });
	});

	it('un token válido conecta la cuenta y Rust lo envía desde el llavero', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_valid');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toHaveText('Conectado como @octo-nexus (Octo Nexus)');
		await expect(byTestId('github-error')).not.toBeExisting();
		expect(fakeGitHub().requests.at(-1)).toMatchObject({ token: 'ghp_e2e_valid', operation: 'Viewer' });
	});

	it('la conexión sobrevive a recargar la app (llavero + SQLite, sin llamar a GitHub)', async () => {
		const before = fakeGitHub().requests.length;
		await reloadApp();
		await expect(byTestId('github-account')).toHaveText('Conectado como @octo-nexus (Octo Nexus)');
		expect(fakeGitHub().requests.length).toBe(before);
	});

	it('desconectar vuelve a pedir token, también tras recargar', async () => {
		await byTestId('github-disconnect').click();
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await reloadApp();
		await expect(byTestId('github-token-input')).toBeDisplayed();
		await expect($('[data-testid="github-account"]')).not.toBeExisting();
		expect(await browser.getUrl()).toContain('/settings');
	});
});
