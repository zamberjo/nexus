import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, eventually, expectTextContent, fakeGitHub, openedInBrowser, queryAppDatabase, reloadApp } from '../support';

const INSTALLER = 'contents of the new installer';
const inDataDir = (name: string) => join(process.env['NEXUS_DATA_DIR']!, name);
const installerLog = () => inDataDir('installer.log');
const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');

function publish(tag: string, sha256: string) {
	fakeGitHub().appRelease = { tag, notesHtml: '<h3>Novedades</h3><ul><li>Vista de semana</li></ul>', file: { name: 'Nexus_linux_amd64.deb', content: INSTALLER, sha256 } };
}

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
		publish('v99.0.0-alpha.16', '0'.repeat(64));
		await reloadApp();
		await appReady();
		await expectTextContent('update-notice-version', '99.0.0-alpha.16');
		const lines = await browser.execute(() => [...document.querySelectorAll('[data-testid="update-notice"] span span')].map((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().height < 20));
		expect(lines).toEqual([true, true]);
		await byTestId('update-notice').click();
		await expect(byTestId('update-title')).toHaveText('Nexus 99.0.0-alpha.16 está disponible');
		await expect(byTestId('update-notes')).toHaveText(expect.stringContaining('Vista de semana'));
		await byTestId('update-page').click();
		await browser.waitUntil(() => openedInBrowser().includes('https://github.com/zamberjo/nexus/releases/tag/v99.0.0-alpha.16'), { timeoutMsg: 'the release page never opened' });
		await browser.keys(KEY.escape);
		await expect(byTestId('update-dialog')).not.toBeExisting();
	});

	it('an installer that does not match its SHA-256 is not installed', async () => {
		await byTestId('update-notice').click();
		await byTestId('update-install').click();
		await expect(byTestId('update-error')).toHaveText(expect.stringContaining('no coincide'));
		expect(existsSync(installerLog())).toBe(false);
		await byTestId('update-close').click();
	});

	it('dismissing the password dialog leaves the update ready to try again', async () => {
		publish('v99.0.1', createHash('sha256').update(INSTALLER).digest('hex'));
		await reloadApp();
		await appReady();
		writeFileSync(inDataDir('pkexec-dismiss'), '');
		writeFileSync(inDataDir('pkexec-wait'), '');
		await byTestId('update-notice').click();
		await byTestId('update-install').click();
		await expect(byTestId('update-progress')).toHaveAttribute('data-phase', 'installing');
		await expect(byTestId('update-install')).toBeDisabled();
		rmSync(inDataDir('pkexec-wait'));
		await expect(byTestId('update-install')).toBeEnabled();
		await expect(byTestId('update-progress')).not.toBeExisting();
		await expect(byTestId('update-error')).not.toBeExisting();
		expect(existsSync(installerLog())).toBe(false);
		rmSync(inDataDir('pkexec-dismiss'));
		await byTestId('update-close').click();
	});

	it('the right one is downloaded and installed, and «Salir de Nexus» stops the timer and quits', async () => {
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');

		await byTestId('update-notice').click();
		await byTestId('update-install').click();
		await expect(byTestId('update-finished')).toHaveText(expect.stringContaining('está instalada'));
		const [, path] = /^apt-get install -y (.+Nexus_linux_amd64\.deb)\n$/.exec(readFileSync(installerLog(), 'utf8'))!;
		expect(readFileSync(path!, 'utf8')).toBe(INSTALLER);

		expect(running()).toHaveLength(1);
		await byTestId('update-quit').click();
		await eventually(() => running().length === 0, 'the running time entry was not stopped when quitting');
	});
});
