import { combine, err, ok, type AsyncResult } from '../../shared/result';
import type { NetworkError, StorageError, UpdateInstallError, ValidationError } from '../../shared/errors';
import type { AppPackage, AppRelease, AppUpdatesPort, Installer } from '../ports/app-updates';
import type { GitHubError } from '../ports/github';
import { AppVersion } from './app-version';

export interface AvailableUpdate {
	readonly version: string;
	/** Release page on GitHub. */
	readonly url: string;
	readonly notesHtml: string;
	/** `null` if this installation can't be updated from the app: the release page has the files. */
	readonly installer: Installer | null;
}

/**
 * Fixed name each installer is published under (`release.yml`). An AppImage is
 * a loose file the user keeps wherever they want: there is nothing to install.
 */
const INSTALLER_NAME: Readonly<Record<AppPackage, string | null>> = {
	deb: 'Nexus_linux_amd64.deb',
	rpm: 'Nexus_linux_x86_64.rpm',
	appimage: null,
	nsis: 'Nexus_windows_x64-setup.exe',
	dmg: 'Nexus_macos_universal.dmg'
};

function installerFor(release: AppRelease, appPackage: AppPackage | null): Installer | null {
	const name = appPackage === null ? null : INSTALLER_NAME[appPackage];
	const file = release.files.find((f) => f.name === name);
	// Without a published hash the download can't be checked, so it isn't offered.
	return file === undefined || file.sha256 === null ? null : { url: file.url, sha256: file.sha256 };
}

/** Is there a release newer than the running version? `null` if not. */
export class CheckForUpdate {
	constructor(private readonly updates: AppUpdatesPort) {}

	async execute(): AsyncResult<AvailableUpdate | null, GitHubError | StorageError | ValidationError> {
		const [build, release] = await Promise.all([this.updates.currentBuild(), this.updates.latestRelease()]);
		if (build.isErr()) return err(build.error);
		if (release.isErr()) return err(release.error);
		if (release.value === null) return ok(null);
		const versions = combine([AppVersion.parse(build.value.version), AppVersion.parse(release.value.tag)]);
		if (versions.isErr()) return err(versions.error);
		const [running, latest] = versions.value;
		if (!latest.isNewerThan(running)) return ok(null);
		return ok({ version: latest.text, url: release.value.url, notesHtml: release.value.notesHtml, installer: installerFor(release.value, build.value.package) });
	}
}

/** Downloads and opens the installer of an update; the system takes it from there. */
export class InstallUpdate {
	constructor(private readonly updates: AppUpdatesPort) {}

	execute(installer: Installer): AsyncResult<void, NetworkError | UpdateInstallError> {
		return this.updates.install(installer);
	}
}
