import { err, ok, type AsyncResult } from '../../shared/result';
import type { PullError, PullGitHubProject, PullSummary } from './pull-github-project';
import type { PushTaskFields } from './push-task-fields';
import type { PushSummary, PushTimeSpent } from './push-time-spent';

export interface SyncSummary {
	readonly pull: PullSummary;
	/** Columns and estimates changed in Nexus that were written to GitHub. */
	readonly fieldsPushed: number;
	readonly push: PushSummary;
}

/**
 * Syncs a Project. First the pull, which settles three-way who wins on column
 * and estimate, records the time baseline of new tasks and removes those that
 * no longer pass the filter. Then it pushes local column and estimate changes,
 * and finally the tracked time.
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
