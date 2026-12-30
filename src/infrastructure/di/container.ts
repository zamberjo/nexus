import { LinkPullRequestToTask, ListRecentPullRequests } from '#core/application/tasks/link-pull-request';
import { OpenLink } from '#core/application/tasks/open-link';
import { GetIssueConversation } from '#core/application/tasks/issue-conversation';
import { ConfigureProjectWorkflow } from '#core/application/tasks/workflow';
import type { SystemIdlePort } from '#core/application/ports/system-idle';
import { ReadSystemIdle, ResolveIdlePeriod } from '#core/application/timetracking/idle';
import { OnAppClose } from '#core/application/timetracking/on-app-close';
import { ResetAllData } from '#core/application/settings/reset';
import { SqliteLocalData } from '../settings/sqlite-local-data';
import type { ExternalBrowserPort } from '#core/application/ports/external-browser';
import { OpenOnGitHub } from '#core/application/tasks/open-on-github';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import type { IdGeneratorPort } from '#core/shared/id-generator';
import { TaskFactory } from '#core/domain/task/task-factory';
import { CreateTask } from '#core/application/tasks/create-task';
import { EditTask } from '#core/application/tasks/edit-task';
import { CompleteTask, ReopenTask, UndoTaskCompletion } from '#core/application/tasks/complete-task';
import { SearchTasks } from '#core/application/tasks/search-tasks';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { StopTimer } from '#core/application/timetracking/stop-timer';
import { LogManualTime } from '#core/application/timetracking/log-manual-time';
import { ChangeDailyCapacity, ReorderPlannedTask, ScheduleTasks, UnscheduleTask } from '#core/application/planning/plan-day';
import { GetPlanRange, MovePlannedTask } from '#core/application/planning/plan-range';
import { GetScheduleRules, UpdateScheduleRules } from '#core/application/planning/schedule-rules';
import { AddFixedBlock, ListFixedBlocks, RemoveFixedBlock } from '#core/application/planning/fixed-blocks';
import { SqliteFixedBlockRepository } from '../persistence/sqlite/repositories/sqlite-fixed-block-repository';
import { ListSprints } from '#core/application/planning/sprints';
import { SqliteProjectIterations } from '../settings/sqlite-project-iterations';
import { GetDayView, ProposeAutoSchedule } from '#core/application/planning/day-view';
import { ConnectGitHub, DisconnectGitHub, GetGitHubConnection } from '#core/application/github/github-connection';
import { PullGitHubProject } from '#core/application/github/pull-github-project';
import { PushTimeSpent } from '#core/application/github/push-time-spent';
import { PushTaskFields } from '#core/application/github/push-task-fields';
import { MoveTaskToColumn } from '#core/application/tasks/move-task-to-column';
import { GetTask } from '#core/application/tasks/get-task';
import { GetKanbanBoard } from '#core/application/tasks/kanban-board';
import { GetInbox } from '#core/application/tasks/inbox';
import { AssignTask } from '#core/application/tasks/assign-task';
import { DeleteSavedView, ListSavedViews, SaveView } from '#core/application/settings/saved-views';
import { SqliteSavedViews } from '../settings/sqlite-saved-views';
import { AdjustTimeEntry, DeleteTimeEntry, ListTimeEntries } from '#core/application/timetracking/time-blocks';
import { GetLastTimedTask, ResumeTimer } from '#core/application/timetracking/resume-timer';
import { SyncGitHubProject } from '#core/application/github/sync-github-project';
import { SyncAllGitHubProjects } from '#core/application/github/sync-all-github-projects';
import {
	AddGitHubProject,
	ChangeProjectImportFilter,
	ConfigureProjectPriority,
	FindGitHubProjectByUrl,
	GetGitHubProjectFields,
	ListConfiguredProjects,
	ListGitHubProjects,
	RemoveGitHubProject
} from '#core/application/github/github-projects';
import type { SecureCredentialPort } from '#core/application/ports/secure-credentials';
import { GraphQLGitHubAdapter } from '../github/graphql-github-adapter';
import { SqliteProjectItemOrder } from '../persistence/sqlite/sqlite-project-item-order';
import { GraphQLGitHubInbox } from '../github-inbox/graphql-github-inbox';
import { SqliteFollowedRepositories, SqliteInboxSnapshotStore, SqliteInboxTriageRepository, SqliteSavedSearches } from '../github-inbox/sqlite-github-inbox';
import {
	CommentOnGitHub,
	DeleteSavedSearch,
	FollowRepository,
	GetGitHubConversation,
	GetGitHubInbox,
	ListFollowedRepositories,
	ListSavedSearches,
	RefreshGitHubInbox,
	RunGitHubSearch,
	SaveSearch,
	TriageInboxItems
} from '#core/application/github-inbox/use-cases';
import type { GraphQLTransport } from '../github/graphql-transport';
import { DomainEventLog } from '../persistence/sqlite/domain-event-log';
import { SqliteGitHubProjectConfigRepository } from '../persistence/sqlite/repositories/sqlite-github-project-config-repository';
import { SqliteDailyPlanRepository } from '../persistence/sqlite/repositories/sqlite-daily-plan-repository';
import { SqliteTaskRepository } from '../persistence/sqlite/repositories/sqlite-task-repository';
import { SqliteTimeEntryRepository } from '../persistence/sqlite/repositories/sqlite-time-entry-repository';
import type { SqlDatabase } from '../persistence/sqlite/sql-database';
import { SqlitePlanningSettings } from '../settings/sqlite-planning-settings';
import { SqliteAppearanceSettings } from '../settings/sqlite-appearance-settings';
import { GetLanguagePreference, GetThemePreference, SetLanguagePreference, SetThemePreference } from '#core/application/settings/appearance';
import { GetPreferences, UpdatePreferences } from '#core/application/settings/preferences';
import type { AppUpdatesPort } from '#core/application/ports/app-updates';
import { CheckForUpdate, InstallUpdate } from '#core/application/updates/check-for-update';
import { SqliteUserPreferences } from '../settings/sqlite-user-preferences';
import { SqliteTimeSyncState } from '../persistence/sqlite/sqlite-time-sync-state';
import { SqliteSyncScope } from '../settings/sqlite-sync-scope';
import { ChangeSyncScope, GetSyncScope, SuggestScopeOwners } from '#core/application/github/sync-scope';
import { SqliteDescriptionEdits } from '../persistence/sqlite/sqlite-description-edits';
import { ListDescriptionChanges, MarkDescriptionSeen } from '#core/application/github/description-edits';
import { SqliteRemoteFields } from '../persistence/sqlite/sqlite-remote-fields';
import { SqliteGitHubConnectionStore } from '../settings/sqlite-github-connection-store';

export interface NexusDeps {
	readonly db: SqlDatabase;
	readonly clock: ClockPort;
	readonly ids: IdGeneratorPort;
	/** System keychain (GitHub token). */
	readonly credentials: SecureCredentialPort;
	/** Transport to the GitHub GraphQL API; it adds the token from the keychain. */
	readonly graphql: GraphQLTransport;
	/** System browser (opens issues and PRs on GitHub). */
	readonly browser: ExternalBrowserPort;
	/** Desktop idle time (to ask what to do with an idle period). */
	readonly idle: SystemIdlePort;
	readonly updates: AppUpdatesPort;
}

/** All the UI and routes get: use cases, never repositories or SQL. */
export type Nexus = ReturnType<typeof wire>;

const DEVICE_ID_KEY = 'device.id';

/**
 * Composition root. Wires adapters and use cases with constructor injection.
 * It is async because it first needs this device's id, which signs every
 * event in the log.
 */
export async function createNexus(deps: NexusDeps): AsyncResult<Nexus, StorageError> {
	const deviceId = await ensureDeviceId(deps);
	return deviceId.map((id) => wire(deps, id));
}

function wire({ db, clock, ids, credentials, graphql, browser, idle, updates }: NexusDeps, deviceId: string) {
	const events = new DomainEventLog(ids, deviceId);
	const factory = new TaskFactory(ids, clock);
	const tasks = new SqliteTaskRepository(db, factory, events);
	const timeEntries = new SqliteTimeEntryRepository(db, events);
	const plans = new SqliteDailyPlanRepository(db, events);
	const settings = new SqlitePlanningSettings(db, clock);
	const fixedBlocks = new SqliteFixedBlockRepository(db, clock);
	const github = new GraphQLGitHubAdapter(graphql);
	const githubAccount = new SqliteGitHubConnectionStore(db, clock);
	const itemOrder = new SqliteProjectItemOrder(db);
	const iterations = new SqliteProjectIterations(db, clock);
	const githubInbox = new GraphQLGitHubInbox(graphql);
	const inboxSnapshots = new SqliteInboxSnapshotStore(db);
	const inboxTriage = new SqliteInboxTriageRepository(db);
	const followedRepos = new SqliteFollowedRepositories(db, clock);
	const savedSearches = new SqliteSavedSearches(db, clock);
	const projectConfigs = new SqliteGitHubProjectConfigRepository(db, events);
	const timeSync = new SqliteTimeSyncState(db);
	const appearance = new SqliteAppearanceSettings(db, clock);
	const savedViews = new SqliteSavedViews(db, clock);
	const preferences = new SqliteUserPreferences(db, clock);
	const syncScope = new SqliteSyncScope(db, clock);
	const getInbox = new GetGitHubInbox(inboxSnapshots, inboxTriage, githubAccount, preferences, syncScope, clock);
	const startTimer = new StartTimer(tasks, timeEntries, ids, clock, projectConfigs);
	const stopTimer = new StopTimer(timeEntries, clock);
	const logManual = new LogManualTime(tasks, timeEntries, ids, clock);
	const scheduleTasks = new ScheduleTasks(tasks, plans, settings, clock);
	const unscheduleTask = new UnscheduleTask(plans, settings, clock);
	const remoteFields = new SqliteRemoteFields(db);
	const descriptionEdits = new SqliteDescriptionEdits(db);
	const syncProject = new SyncGitHubProject(
		new PullGitHubProject(github, projectConfigs, tasks, timeEntries, factory, timeSync, remoteFields, githubAccount, clock, itemOrder, iterations, descriptionEdits, syncScope),
		new PushTaskFields(github, projectConfigs, tasks, remoteFields, clock),
		new PushTimeSpent(github, projectConfigs, tasks, timeEntries, timeSync, clock)
	);

	return {
		deviceId,
		updates: { check: new CheckForUpdate(updates), install: new InstallUpdate(updates) },
		tasks: {
			create: new CreateTask(factory, tasks),
			edit: new EditTask(tasks, clock),
			moveToColumn: new MoveTaskToColumn(tasks, projectConfigs, clock),
			get: new GetTask(tasks),
			kanban: new GetKanbanBoard(projectConfigs, tasks, itemOrder),
			inbox: new GetInbox(tasks, plans, timeEntries, projectConfigs, clock),
			assign: new AssignTask(tasks, github, clock),
			openOnGitHub: new OpenOnGitHub(tasks, browser),
			conversation: new GetIssueConversation(tasks, github),
			descriptionChanges: { list: new ListDescriptionChanges(descriptionEdits), markSeen: new MarkDescriptionSeen(descriptionEdits) },
			recentPullRequests: new ListRecentPullRequests(github, syncScope),
			linkPullRequest: new LinkPullRequestToTask(tasks, github),
			complete: new CompleteTask(tasks, timeEntries, clock, projectConfigs),
			reopen: new ReopenTask(tasks, clock, projectConfigs),
			undoComplete: new UndoTaskCompletion(tasks, clock),
			search: new SearchTasks(tasks)
		},
		timer: {
			start: startTimer,
			resume: new ResumeTimer(timeEntries, startTimer),
			lastTask: new GetLastTimedTask(timeEntries, tasks),
			entries: new ListTimeEntries(tasks, timeEntries, clock),
			adjust: new AdjustTimeEntry(timeEntries, clock),
			remove: new DeleteTimeEntry(timeEntries, clock),
			stop: stopTimer,
			onAppClose: new OnAppClose(preferences, stopTimer),
			logManual,
			idle: new ReadSystemIdle(idle),
			resolveIdle: new ResolveIdlePeriod(timeEntries, startTimer, logManual)
		},
		planning: {
			dayView: new GetDayView(tasks, plans, timeEntries, settings, fixedBlocks, clock),
			proposeAutoSchedule: new ProposeAutoSchedule(tasks, plans, settings, fixedBlocks, clock),
			range: new GetPlanRange(tasks, plans, settings, fixedBlocks, clock),
			fixedBlocks: { list: new ListFixedBlocks(fixedBlocks), add: new AddFixedBlock(fixedBlocks, ids), remove: new RemoveFixedBlock(fixedBlocks) },
			rules: { get: new GetScheduleRules(settings), update: new UpdateScheduleRules(settings) },
			sprints: new ListSprints(projectConfigs, iterations),
			schedule: scheduleTasks,
			unschedule: unscheduleTask,
			move: new MovePlannedTask(plans, scheduleTasks, unscheduleTask),
			reorder: new ReorderPlannedTask(plans, settings, clock),
			changeCapacity: new ChangeDailyCapacity(plans, settings, clock)
		},
		savedViews: {
			list: new ListSavedViews(savedViews),
			save: new SaveView(savedViews, ids),
			remove: new DeleteSavedView(savedViews)
		},
		appearance: {
			theme: new GetThemePreference(appearance),
			setTheme: new SetThemePreference(appearance),
			language: new GetLanguagePreference(appearance),
			setLanguage: new SetLanguagePreference(appearance)
		},
		preferences: {
			get: new GetPreferences(preferences),
			update: new UpdatePreferences(preferences)
		},
		links: { open: new OpenLink(browser) },
		resetAllData: new ResetAllData(new SqliteLocalData(db), credentials),
		inbox: {
			get: getInbox,
			refresh: new RefreshGitHubInbox(githubInbox, githubAccount, followedRepos, inboxSnapshots, inboxTriage, getInbox, syncScope, clock),
			triage: new TriageInboxItems(githubInbox, inboxSnapshots, inboxTriage, clock),
			conversation: new GetGitHubConversation(github),
			comment: new CommentOnGitHub(githubInbox),
			follows: { list: new ListFollowedRepositories(followedRepos), follow: new FollowRepository(followedRepos) },
			searches: {
				list: new ListSavedSearches(savedSearches),
				save: new SaveSearch(savedSearches, ids),
				remove: new DeleteSavedSearch(savedSearches),
				run: new RunGitHubSearch(githubInbox, githubAccount)
			}
		},
		github: {
			connection: new GetGitHubConnection(credentials, githubAccount),
			connect: new ConnectGitHub(credentials, github, githubAccount, clock),
			disconnect: new DisconnectGitHub(credentials, githubAccount),
			scope: { get: new GetSyncScope(syncScope), change: new ChangeSyncScope(syncScope), suggestions: new SuggestScopeOwners(github, inboxSnapshots) },
			projects: {
				available: new ListGitHubProjects(github, syncScope),
				findByUrl: new FindGitHubProjectByUrl(github),
				fields: new GetGitHubProjectFields(github),
				add: new AddGitHubProject(github, projectConfigs, ids, clock),
				configured: new ListConfiguredProjects(projectConfigs),
				changeImportFilter: new ChangeProjectImportFilter(projectConfigs, clock, tasks, timeEntries, githubAccount),
				remove: new RemoveGitHubProject(projectConfigs, clock),
				configureWorkflow: new ConfigureProjectWorkflow(projectConfigs, clock),
				configurePriority: new ConfigureProjectPriority(projectConfigs, github, clock),
				sync: syncProject,
				syncAll: new SyncAllGitHubProjects(
					new GetGitHubConnection(credentials, githubAccount),
					new ListConfiguredProjects(projectConfigs),
					syncProject
				)
			}
		}
	} as const;
}

/** Stable id of this installation, generated on the app's first start. */
async function ensureDeviceId({ db, clock, ids }: NexusDeps): AsyncResult<string, StorageError> {
	const created = await db.transaction([
		{
			sql: 'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING',
			params: [DEVICE_ID_KEY, JSON.stringify(ids.next()), clock.now().epochMs]
		}
	]);
	if (created.isErr()) return err(new StorageError(created.error.message));
	const rows = await db.select('SELECT value FROM app_settings WHERE key = ?', [DEVICE_ID_KEY]);
	if (rows.isErr()) return err(rows.error);
	const raw = rows.value[0]?.['value'];
	const id: unknown = typeof raw === 'string' ? JSON.parse(raw) : null;
	return typeof id === 'string' ? ok(id) : err(new StorageError(`invalid setting ${DEVICE_ID_KEY}`));
}
