import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, fakeGitHub, openSettings, openedInBrowser, readClipboard, textsOf } from '../support';

const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../package.json'), 'utf8')) as { version: string };
const opened = (test: (url: string) => boolean) => browser.waitUntil(() => openedInBrowser().some(test), { timeoutMsg: `not opened: ${openedInBrowser().join(' ')}` });

describe('About Nexus', () => {
	before(() => appReady());

	it('the sidebar logo opens it with the installed version, its commit and what it brings', async () => {
		await byTestId('sidebar-about').click();
		await expect(byTestId('about-version')).toHaveText(`Versión ${version}`);
		await expect(byTestId('about-commit')).toHaveText(expect.stringMatching(/^[0-9a-f]{7}$/));
		await expect(allByTestId('about-change')).toBeElementsArrayOfSize({ gte: 1 });
		await expect(byTestId('about-previous-version')).not.toBeExisting();
		await byTestId('about-previous').click();
		expect((await textsOf('about-previous-version'))[0]).toContain('0.2.0-alpha');
		await expect(byTestId('about-detail-data')).toHaveText(process.env['NEXUS_DATA_DIR']!);
	});

	it("the author's site, the commit and a report with the version open in the browser", async () => {
		await byTestId('about-author').click();
		await opened((url) => url === 'https://josezambudiobernabeu.com');
		await expect(byTestId('about-license')).toHaveText('Software libre con licencia AGPL 3, sin garantía');
		await byTestId('about-license').click();
		await opened((url) => url === 'https://github.com/zamberjo/nexus/blob/main/LICENSE');
		await byTestId('about-commit').click();
		await opened((url) => /^https:\/\/github\.com\/zamberjo\/nexus\/commit\/[0-9a-f]{40}$/.test(url));
		await byTestId('about-report').click();
		await opened((url) => url.startsWith('https://github.com/zamberjo/nexus/issues/new?') && (new URL(url).searchParams.get('body') ?? '').includes(`Nexus ${version}`));
	});

	it('the copied details leave out the data folder', async () => {
		await byTestId('about-copy').click();
		await byTestId('about-close').click();
		const copied = await readClipboard();
		expect(copied).toContain(`Nexus ${version}`);
		expect(copied).toContain('SQLite: 3.');
		expect(copied).not.toContain(process.env['NEXUS_DATA_DIR']!);
	});

	it('from Settings it checks for updates: none first, then a new one that opens its dialog', async () => {
		await openSettings('apariencia');
		await byTestId('settings-about').click();
		await byTestId('about-check').click();
		await expect(byTestId('about-check-result')).toHaveText('Tienes la última versión.');
		// Keys stay in the dialog: 2 would go to Preferencias.
		await browser.keys('2');
		expect(new URL(await browser.getUrl()).pathname).toBe('/settings/apariencia');
		fakeGitHub().appRelease = { tag: 'v9.0.0', notesHtml: '<p>Lo nuevo</p>', file: { name: 'Nexus_linux_amd64.deb', content: 'deb', sha256: 'x' } };
		await byTestId('about-check').click();
		await byTestId('about-update').click();
		await expect(byTestId('about-dialog')).not.toBeExisting();
		await expect(byTestId('update-dialog')).toBeDisplayed();
		await byTestId('update-close').click();
	});

	it('the palette opens it and Esc closes it', async () => {
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('acerca');
		await browser.keys(KEY.enter);
		await expect(byTestId('about-dialog')).toBeDisplayed();
		await browser.keys(KEY.escape);
		await expect(byTestId('about-dialog')).not.toBeExisting();
	});
});
