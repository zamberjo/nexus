import type { GitHubPort } from '#core/application/ports/github';
import type { GitHubConnectionStore } from '#core/application/ports/github-connection-store';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { PushTaskFields } from '#core/application/github/push-task-fields';
import { PushTimeSpent } from '#core/application/github/push-time-spent';
import { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { SqliteSyncScope } from '#infrastructure/settings/sqlite-sync-scope';
import { SqliteDescriptionEdits } from '#infrastructure/persistence/sqlite/sqlite-description-edits';
import { SqliteRemoteFields } from '#infrastructure/persistence/sqlite/sqlite-remote-fields';
import { SqliteTimeSyncState } from '#infrastructure/persistence/sqlite/sqlite-time-sync-state';
import { SqliteProjectItemOrder } from '#infrastructure/persistence/sqlite/sqlite-project-item-order';
import { SqliteProjectIterations } from '#infrastructure/settings/sqlite-project-iterations';
import type { testApp } from './app';

/** Pull, field push, time push and full sync over the test app. */
export function githubSync(app: ReturnType<typeof testApp>, github: GitHubPort, account: GitHubConnectionStore) {
	const timeSync = new SqliteTimeSyncState(app.db);
	const remoteFields = new SqliteRemoteFields(app.db);
	const pull = new PullGitHubProject(github, app.projectConfigs, app.tasks, app.timeEntries, app.factory, timeSync, remoteFields, account, app.clock, new SqliteProjectItemOrder(app.db), new SqliteProjectIterations(app.db, app.clock), new SqliteDescriptionEdits(app.db), new SqliteSyncScope(app.db, app.clock));
	const pushFields = new PushTaskFields(github, app.projectConfigs, app.tasks, remoteFields, app.clock);
	const pushTime = new PushTimeSpent(github, app.projectConfigs, app.tasks, app.timeEntries, timeSync, app.clock);
	return { pull, pushFields, pushTime, sync: new SyncGitHubProject(pull, pushFields, pushTime) };
}
