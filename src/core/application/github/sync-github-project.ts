import { err, ok, type AsyncResult } from '../../shared/result';
import type { PullError, PullGitHubProject, PullSummary } from './pull-github-project';
import type { PushSummary, PushTimeSpent } from './push-time-spent';

export interface SyncSummary {
	readonly pull: PullSummary;
	readonly push: PushSummary;
}

/**
 * Sincroniza un Project: primero descarga (para que las tareas nuevas tengan
 * su base de tiempo y las quitadas no se suban) y después sube el tiempo
 * imputado.
 */
export class SyncGitHubProject {
	constructor(
		private readonly pull: PullGitHubProject,
		private readonly push: PushTimeSpent
	) {}

	async execute(configId: string): AsyncResult<SyncSummary, PullError> {
		const pulled = await this.pull.execute(configId);
		if (pulled.isErr()) return err(pulled.error);
		const pushed = await this.push.execute(configId);
		if (pushed.isErr()) return err(pushed.error);
		return ok({ pull: pulled.value, push: pushed.value });
	}
}
