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

export interface AppUpdatesPort {
	currentBuild(): AsyncResult<AppBuild, StorageError>;
	latestRelease(): AsyncResult<AppRelease | null, GitHubError>;
	install(installer: Installer): AsyncResult<void, NetworkError | UpdateInstallError>;
}
