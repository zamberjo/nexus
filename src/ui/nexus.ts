import type { Result } from '#core/shared/result';
import type { StorageError } from '#core/shared/errors';
import { createDesktopNexus } from '#infrastructure/di/desktop';
import type { Nexus } from '#infrastructure/di/container';

let instance: Promise<Result<Nexus, StorageError>> | null = null;

/** The app's Nexus, created once and shared by every screen. */
export function nexus(): Promise<Result<Nexus, StorageError>> {
	instance ??= createDesktopNexus();
	return instance;
}
