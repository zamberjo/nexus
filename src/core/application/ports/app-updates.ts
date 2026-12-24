import type { AsyncResult } from '../../shared/result';
import type { NetworkError, StorageError, UpdateInstallError } from '../../shared/errors';
import type { GitHubError } from './github';

export type AppPackage = 'deb' | 'rpm' | 'appimage' | 'nsis' | 'dmg';

export interface AppBuild {
	readonly version: string;
	/** `null` in a development build. */
	readonly package: AppPackage | null;
}

export interface ReleaseFile {
	readonly name: string;
	readonly url: string;
	readonly sha256: string | null;
}

export interface AppRelease {
	readonly tag: string;
	readonly url: string;
	readonly notesHtml: string;
	readonly files: readonly ReleaseFile[];
}

export interface Installer {
	readonly url: string;
	readonly sha256: string;
}

/** `opened`: the system has the installer open and the user has to finish there. */
export type InstallOutcome = 'installed' | 'opened';

/** `percent` is `null` while the size is unknown. Installing reports no progress of its own. */
export type InstallProgress = { readonly phase: 'downloading'; readonly percent: number | null } | { readonly phase: 'installing' };

export interface AppUpdatesPort {
	currentBuild(): AsyncResult<AppBuild, StorageError>;
	latestRelease(): AsyncResult<AppRelease | null, GitHubError>;
	install(installer: Installer, onProgress: (progress: InstallProgress) => void): AsyncResult<InstallOutcome, NetworkError | UpdateInstallError>;
}
