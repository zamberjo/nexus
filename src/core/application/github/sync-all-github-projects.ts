import { err, ok, type AsyncResult } from '../../shared/result';
import type { AppError, StorageError } from '../../shared/errors';
import type { ListConfiguredProjects } from './github-projects';
import type { GetGitHubConnection } from './github-connection';
import type { SyncGitHubProject, SyncSummary } from './sync-github-project';

export type ProjectSyncOutcome =
	| { readonly configId: string; readonly status: 'synced'; readonly summary: SyncSummary }
	| { readonly configId: string; readonly status: 'failed'; readonly error: AppError };

export type SyncAllResult =
	| { readonly status: 'disconnected' }
	| { readonly status: 'done'; readonly projects: readonly ProjectSyncOutcome[] };

/**
 * Sincroniza todos los Projects que sigue Nexus: lo que lanza la
 * sincronización automática. Sin cuenta conectada no hace nada. Que falle
 * un Project (sin permiso, borrado en GitHub) no impide sincronizar el resto.
 */
export class SyncAllGitHubProjects {
	constructor(
		private readonly connection: GetGitHubConnection,
		private readonly configured: ListConfiguredProjects,
		private readonly sync: SyncGitHubProject
	) {}

	async execute(): AsyncResult<SyncAllResult, StorageError> {
		const connection = await this.connection.execute();
		if (connection.isErr()) return err(connection.error);
		if (connection.value.status === 'disconnected') return ok({ status: 'disconnected' });

		const configs = await this.configured.execute();
		if (configs.isErr()) return err(configs.error);
		const projects: ProjectSyncOutcome[] = [];
		for (const config of configs.value) {
			const configId = config.id.value;
			const synced = await this.sync.execute(configId);
			projects.push(
				synced.isOk() ? { configId, status: 'synced', summary: synced.value } : { configId, status: 'failed', error: synced.error }
			);
		}
		return ok({ status: 'done', projects });
	}
}
