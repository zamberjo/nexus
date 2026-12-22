import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, eventually, expectTextContent, fakeGitHub, openedInBrowser, queryAppDatabase, reloadApp } from '../support';

const INSTALLER = 'contents of the new installer';
const installerLog = () => join(process.env['NEXUS_DATA_DIR']!, 'installer.log');
const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');

function publish(tag: string, sha256: string) {
	fakeGitHub().appRelease = { tag, notesHtml: '<h3>Novedades</h3><ul><li>Vista de semana</li></ul>', file: { name: 'Nexus_linux_amd64.deb', content: INSTALLER, sha256 } };
}

/**
 * A newer release on GitHub shows a notice in the sidebar; its dialog shows
 * the notes, downloads the installer, checks it and opens it, and quits the app.
 */
describe('New version of the app', () => {
	before(async () => {
		await appReady();
	});

	it('without a newer release there is no notice', async () => {
		publish('v0.0.1', '');
		await reloadApp();
		await appReady();
		await browser.pause(500);
		await expect(byTestId('update-notice')).not.toBeExisting();
	});

	it('a newer one shows in the sidebar, and its dialog has the version and the notes', async () => {
		publish('v99.0.0', '0'.repeat(64));
		await reloadApp();
		await appReady();
		await expectTextContent('update-notice-version', '99.0.0');
		await byTestId('update-notice').click();
		await expect(byTestId('update-title')).toHaveText('Nexus 99.0.0 está disponible');
		await expect(byTestId('update-notes')).toHaveText(expect.stringContaining('Vista de semana'));
		await byTestId('update-page').click();
		await browser.waitUntil(() => openedInBrowser().includes('https://github.com/zamberjo/nexus/releases/tag/v99.0.0'), { timeoutMsg: 'the release page never opened' });
		await browser.keys(KEY.escape);
		await expect(byTestId('update-dialog')).not.toBeExisting();
	});

	it('an installer that does not match its SHA-256 is not opened', async () => {
		await byTestId('update-notice').click();
		await byTestId('update-install').click();
		await expect(byTestId('update-error')).toHaveText(expect.stringContaining('no coincide'));
		expect(existsSync(installerLog())).toBe(false);
		await byTestId('update-close').click();
	});

	it('the right one is downloaded and opened, and «Salir de Nexus» stops the timer and quits', async () => {
		publish('v99.0.1', createHash('sha256').update(INSTALLER).digest('hex'));
		await reloadApp();
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');

		await byTestId('update-notice').click();
		await byTestId('update-install').click();
		await expect(byTestId('update-opened')).toBeDisplayed();
		const path = readFileSync(installerLog(), 'utf8');
		expect(path.endsWith('Nexus_linux_amd64.deb')).toBe(true);
		expect(readFileSync(path, 'utf8')).toBe(INSTALLER);

		expect(running()).toHaveLength(1);
		await byTestId('update-quit').click();
		await eventually(() => running().length === 0, 'the running time entry was not stopped when quitting');
	});
});
