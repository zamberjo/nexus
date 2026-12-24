import { Channel, invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { GitHubApiError, NetworkError, StorageError, UpdateInstallError } from '#core/shared/errors';
import type { AppBuild, AppPackage, AppRelease, AppUpdatesPort, Installer, InstallOutcome, InstallProgress, ReleaseFile } from '#core/application/ports/app-updates';
import type { GitHubError } from '#core/application/ports/github';
import { field } from '../github/graphql-github-adapter';
import { toGitHubError } from '../github/tauri-graphql-transport';
import type { Invoke } from '../persistence/sqlite/tauri-sql-database';

const PACKAGES: readonly AppPackage[] = ['deb', 'rpm', 'appimage', 'nsis', 'dmg'];

export class TauriAppUpdates implements AppUpdatesPort {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	async currentBuild(): AsyncResult<AppBuild, StorageError> {
		try {
			const build = await this.invoke<unknown>('app_build', {});
			return ok({ version: String(field(build, 'version')), package: PACKAGES.find((p) => p === field(build, 'package')) ?? null });
		} catch (e) {
			return err(new StorageError(`cannot read the app version: ${String(e)}`));
		}
	}

	async latestRelease(): AsyncResult<AppRelease | null, GitHubError> {
		try {
			return toRelease(await this.invoke<unknown>('latest_release', {}));
		} catch (e) {
			return err(toGitHubError(e));
		}
	}

	async install(installer: Installer, onProgress: (progress: InstallProgress) => void): AsyncResult<InstallOutcome, NetworkError | UpdateInstallError> {
		try {
			return ok(await this.invoke<InstallOutcome>('install_update', { url: installer.url, sha256: installer.sha256, progress: new Channel<InstallProgress>(onProgress) }));
		} catch (e) {
			const message = String(field(e, 'message') ?? e);
			const kind = field(e, 'kind');
			return err(kind === 'network' ? new NetworkError(message) : new UpdateInstallError(message, kind === 'rejected' || kind === 'cancelled' ? kind : 'failed'));
		}
	}
}

export function toRelease(raw: unknown): Result<AppRelease | null, GitHubApiError> {
	if (raw === null) return ok(null);
	const tag = field(raw, 'tag_name');
	const url = field(raw, 'html_url');
	const notes = field(raw, 'body_html');
	const assets = field(raw, 'assets');
	if (typeof tag !== 'string' || typeof url !== 'string' || !Array.isArray(assets)) return err(new GitHubApiError('unexpected release shape'));
	return ok({ tag, url, notesHtml: typeof notes === 'string' ? notes : '', files: assets.flatMap((a) => toFile(a) ?? []) });
}

function toFile(asset: unknown): ReleaseFile | null {
	const name = field(asset, 'name');
	const url = field(asset, 'browser_download_url');
	const digest = field(asset, 'digest');
	if (typeof name !== 'string' || typeof url !== 'string') return null;
	return { name, url, sha256: typeof digest === 'string' ? (/^sha256:([0-9a-f]{64})$/i.exec(digest)?.[1] ?? null) : null };
}
