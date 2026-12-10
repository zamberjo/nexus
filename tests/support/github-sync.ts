import type { GitHubPort } from '#core/application/ports/github';
import type { GitHubConnectionStore } from '#core/application/ports/github-connection-store';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { PushTaskFields } from '#core/application/github/push-task-fields';
import { PushTimeSpent } from '#core/application/github/push-time-spent';
import { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { SqliteRemoteFields } from '#infrastructure/persistence/sqlite/sqlite-remote-fields';
import { SqliteTimeSyncState } from '#infrastructure/persistence/sqlite/sqlite-time-sync-state';
import { SqliteProjectItemOrder } from '#infrastructure/persistence/sqlite/sqlite-project-item-order';
import type { testApp } from './app';

/** Descarga, subida de campos, subida de tiempo y sincronización completa sobre la app de test. */
export function githubSync(app: ReturnType<typeof testApp>, github: GitHubPort, account: GitHubConnectionStore) {
	const timeSync = new SqliteTimeSyncState(app.db);
	const remoteFields = new SqliteRemoteFields(app.db);
	const pull = new PullGitHubProject(github, app.projectConfigs, app.tasks, app.timeEntries, app.factory, timeSync, remoteFields, account, app.clock, new SqliteProjectItemOrder(app.db));
	const pushFields = new PushTaskFields(github, app.projectConfigs, app.tasks, remoteFields, app.clock);
	const pushTime = new PushTimeSpent(github, app.projectConfigs, app.tasks, app.timeEntries, timeSync, app.clock);
	return { pull, pushFields, pushTime, sync: new SyncGitHubProject(pull, pushFields, pushTime) };
}
