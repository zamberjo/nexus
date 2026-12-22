import type { AsyncResult } from '../../shared/result';
import type { NetworkError, StorageError, UpdateInstallError } from '../../shared/errors';
import type { GitHubError } from './github';

/** How the running app was installed, which decides its installer. */
export type AppPackage = 'deb' | 'rpm' | 'appimage' | 'nsis' | 'dmg';

export interface AppBuild {
	readonly version: string;
	/** `null` in a development build. */
	readonly package: AppPackage | null;
}

/** A file attached to a release. `sha256` is `null` if GitHub doesn't publish it. */
export interface ReleaseFile {
	readonly name: string;
	readonly url: string;
	readonly sha256: string | null;
}

export interface AppRelease {
	/** Tag, e.g. `v0.3.0`. */
	readonly tag: string;
	readonly url: string;
	readonly notesHtml: string;
	readonly files: readonly ReleaseFile[];
}

export interface Installer {
	readonly url: string;
	readonly sha256: string;
}

/** Where new versions of the app come from, and how one is installed. */
export interface AppUpdatesPort {
	currentBuild(): AsyncResult<AppBuild, StorageError>;
	/** The latest published release; `null` if there is none. */
	latestRelease(): AsyncResult<AppRelease | null, GitHubError>;
	/** Downloads the installer, checks its SHA-256 and opens it. The system asks the user to confirm. */
	install(installer: Installer): AsyncResult<void, NetworkError | UpdateInstallError>;
}
