import { err, ok, type AsyncResult } from '../../shared/result';
import type { PullError, PullGitHubProject, PullSummary } from './pull-github-project';
import type { PushTaskFields } from './push-task-fields';
import type { PushSummary, PushTimeSpent } from './push-time-spent';

export interface SyncSummary {
	readonly pull: PullSummary;
	/** Columnas y estimaciones cambiadas en Nexus que se han escrito en GitHub. */
	readonly fieldsPushed: number;
	readonly push: PushSummary;
}

/**
 * Sincroniza un Project: primero descarga, que resuelve en tres vías qué
 * gana en columna y estimación, anota la base de tiempo de las tareas nuevas
 * y quita las que ya no pasan el filtro. Después sube los cambios locales de
 * columna y estimación, y por último el tiempo imputado.
 */
export class SyncGitHubProject {
	constructor(
		private readonly pull: PullGitHubProject,
		private readonly pushFields: PushTaskFields,
		private readonly pushTime: PushTimeSpent
	) {}

	async execute(configId: string): AsyncResult<SyncSummary, PullError> {
		const pulled = await this.pull.execute(configId);
		if (pulled.isErr()) return err(pulled.error);
		const fields = await this.pushFields.execute(configId);
		if (fields.isErr()) return err(fields.error);
		const pushed = await this.pushTime.execute(configId);
		if (pushed.isErr()) return err(pushed.error);
		return ok({ pull: pulled.value, fieldsPushed: fields.value, push: pushed.value });
	}
}
