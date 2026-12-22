import { describe, expect, it } from 'vitest';
import { AppVersion } from '#core/application/updates/app-version';
import { CheckForUpdate } from '#core/application/updates/check-for-update';
import type { AppRelease } from '#core/application/ports/app-updates';
import { toRelease } from '#infrastructure/updates/tauri-app-updates';
import { FixedUpdates } from '../../support/fixed-updates';
import { unwrap, unwrapErr } from '../../support/fixtures';

const version = (text: string) => unwrap(AppVersion.parse(text));

describe('App version order', () => {
	it('follows Semantic Versioning: numbers as numbers, and prereleases before the final version', () => {
		const ordered = ['0.1.9', '0.2.0-alpha', '0.2.0-alpha.9', '0.2.0-alpha.10', '0.2.0-beta.0', '0.2.0-rc.1', '0.2.0', '0.2.1-alpha.0', '0.10.0', '1.0.0'];
		for (const [i, older] of ordered.entries()) {
			for (const newer of ordered.slice(i + 1)) {
				expect([newer, older, version(newer).isNewerThan(version(older))]).toEqual([newer, older, true]);
				expect([older, newer, version(older).isNewerThan(version(newer))]).toEqual([older, newer, false]);
			}
			expect(version(older).isNewerThan(version(`v${older}`))).toBe(false);
		}
	});

	it('anything else is not a version', () => {
		for (const text of ['', 'latest', '1.2', 'v1.2.3.4']) expect(unwrapErr(AppVersion.parse(text)).kind).toBe('ValidationError');
	});
});

describe('Looking for a new version of the app', () => {
	const SHA = 'a'.repeat(64);
	const release = (tag: string, names: readonly string[] = ['Nexus_linux_amd64.deb', 'Nexus_linux_x86_64.AppImage']): AppRelease => ({
		tag,
		url: `https://github.com/zamberjo/nexus/releases/tag/${tag}`,
		notesHtml: '<p>Novedades</p>',
		files: names.map((name) => ({ name, url: `https://github.com/zamberjo/nexus/releases/download/${tag}/${name}`, sha256: SHA }))
	});
	const check = (updates: FixedUpdates) => new CheckForUpdate(updates).execute();

	it('a newer release comes with the installer of this package', async () => {
		const found = unwrap(await check(new FixedUpdates({ version: '0.2.0-alpha.14', package: 'deb' }, release('v0.2.0-alpha.15'))));
		expect(found).toMatchObject({ version: '0.2.0-alpha.15', installer: { url: 'https://github.com/zamberjo/nexus/releases/download/v0.2.0-alpha.15/Nexus_linux_amd64.deb', sha256: SHA } });
	});

	it('the same version, an older one or no release at all is not an update', async () => {
		for (const latest of [release('v0.2.0'), release('v0.1.0'), null]) expect(unwrap(await check(new FixedUpdates({ version: '0.2.0', package: 'deb' }, latest)))).toBeNull();
	});

	it('without an installer to check and open, it only points to the release page', async () => {
		const unchecked = { ...release('v0.3.0'), files: release('v0.3.0').files.map((f) => ({ ...f, sha256: null })) };
		for (const updates of [
			new FixedUpdates({ version: '0.2.0', package: 'appimage' }, release('v0.3.0')),
			new FixedUpdates({ version: '0.2.0', package: null }, release('v0.3.0')),
			new FixedUpdates({ version: '0.2.0', package: 'rpm' }, release('v0.3.0')),
			new FixedUpdates({ version: '0.2.0', package: 'deb' }, unchecked)
		]) {
			expect(unwrap(await check(updates))).toMatchObject({ version: '0.3.0', installer: null });
		}
	});

	it('offline it is a network error', async () => {
		const updates = new FixedUpdates();
		updates.offline = true;
		expect(unwrapErr(await check(updates)).kind).toBe('NetworkError');
	});

	it("reads GitHub's release, and ignores a digest that is not SHA-256", () => {
		const raw = {
			tag_name: 'v0.3.0',
			html_url: 'https://github.com/zamberjo/nexus/releases/tag/v0.3.0',
			body_html: '<p>x</p>',
			assets: [
				{ name: 'a.deb', browser_download_url: 'https://x/a.deb', digest: `sha256:${SHA}` },
				{ name: 'b.deb', browser_download_url: 'https://x/b.deb', digest: 'md5:123' },
				{ name: 'c.deb', browser_download_url: 'https://x/c.deb', digest: null }
			]
		};
		expect(unwrap(toRelease(raw))?.files.map((f) => f.sha256)).toEqual([SHA, null, null]);
		expect(unwrap(toRelease(null))).toBeNull();
		expect(unwrapErr(toRelease({ message: 'nope' })).kind).toBe('GitHubApiError');
	});
});
