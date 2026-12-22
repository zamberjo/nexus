import { err, ok, type AsyncResult } from '#core/shared/result';
import { NetworkError, type StorageError, type UpdateInstallError } from '#core/shared/errors';
import type { AppBuild, AppRelease, AppUpdatesPort, Installer } from '#core/application/ports/app-updates';
import type { GitHubError } from '#core/application/ports/github';

/** Installed version and latest release set by the test (the real ones are covered by Rust tests and the e2e suite). */
export class FixedUpdates implements AppUpdatesPort {
	readonly installed: Installer[] = [];
	offline = false;

	constructor(
		public build: AppBuild = { version: '0.2.0', package: null },
		public release: AppRelease | null = null
	) {}

	async currentBuild(): AsyncResult<AppBuild, StorageError> {
		return ok(this.build);
	}

	async latestRelease(): AsyncResult<AppRelease | null, GitHubError> {
		return this.offline ? err(new NetworkError('offline')) : ok(this.release);
	}

	async install(installer: Installer): AsyncResult<void, NetworkError | UpdateInstallError> {
		this.installed.push(installer);
		return ok(undefined);
	}
}
