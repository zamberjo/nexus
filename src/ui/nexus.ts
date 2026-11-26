import type { Result } from '#core/shared/result';
import type { StorageError } from '#core/shared/errors';
import { createDesktopNexus } from '#infrastructure/di/desktop';
import type { Nexus } from '#infrastructure/di/container';

let instance: Promise<Result<Nexus, StorageError>> | null = null;

/** Nexus de la app, creado una sola vez y compartido por todas las pantallas. */
export function nexus(): Promise<Result<Nexus, StorageError>> {
	instance ??= createDesktopNexus();
	return instance;
}
