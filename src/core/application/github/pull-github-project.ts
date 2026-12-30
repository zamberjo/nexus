import { combine, combineAll, err, ok, type AsyncResult, type Result } from '../../shared/result';
import { Instant } from '../../shared/time';
import { GitHubNotConnectedError, NotFoundError, type StorageError, type ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { GitHubProjectConfig } from '../../domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { GitHubIssueId, GitHubLink, PullRequestRef } from '../../domain/task/github-refs';
import { LinkedPullRequest } from '../../domain/task/linked-pull-request';
import { IssueDetails } from '../../domain/task/issue-details';
import type { Task } from '../../domain/task/task';
import { KanbanColumn } from '../../domain/task/kanban-column';
import type { TaskFactory } from '../../domain/task/task-factory';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByProjectConfigSpec } from '../../domain/task/task-specifications';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { TaskTitle } from '../../domain/task/task-title';
import { TaskPriority } from '../../domain/task/task-priority';
import { DurationMinutes } from '../../domain/timetracking/duration-minutes';
import { nextDescriptionEdit } from './description-edits';
import type { DescriptionEdit, DescriptionEditsStore } from '../ports/description-edits';
import type { SyncScope } from '../../domain/project/sync-scope';
import type { SyncScopeStore } from '../ports/sync-scope';
import type { ProjectIterationsStore } from '../ports/project-iterations';
import type { ProjectItemOrderStore } from '../ports/project-item-order';
import type { GitHubConnectionStore } from '../ports/github-connection-store';
import type { TimeSyncStateStore } from '../ports/time-sync-state';
import type { RemoteFields, RemoteFieldsStore } from '../ports/remote-fields';
import type { TaskId } from '../../domain/task/task-id';
import { TimeSyncPolicy } from '../../domain/timetracking/time-sync-policy';
import type { GitHubError, GitHubPort, GitHubProjectItem } from '../ports/github';
import { loadConfig } from './github-projects';

export interface PullSummary {
	/** New issues turned into tasks. */
	readonly created: number;
	/** Existing tasks that changed (title, column, estimate, open/closed). */
	readonly updated: number;
	/** Removed tasks: their item no longer passes the filter or left the Project. */
	readonly removed: number;
	/** Issues left out by the import filter (or closed without a task). */
	readonly skipped: number;
	/** Descriptions someone else changed since the last pull. */
	readonly descriptionChanges: readonly DescriptionChange[];
	readonly pulledAt: Instant;
}

export interface DescriptionChange {
	readonly taskId: string;
	/** `owner/repo#n`. */
	readonly reference: string;
	readonly title: string;
	readonly editor: string | null;
}

export type PullError = ValidationError | NotFoundError | StorageError | GitHubError;

/**
 * Pulls the issues of a Project v2 and makes the tasks match the Project as
 * seen through its import filter.
 *
 * - Item that passes the filter: its task is created, updated, or restored if
 *   it had been removed. GitHub wins on the title and on closing; column,
 *   estimate (if mapped) and priority are reconciled three ways (see
 *   `applyRemote`), and pushing local changes is `PushTaskFields`' job. A
 *   closed issue without a task is not created.
 * - Item that no longer passes the filter (e.g. moved to an excluded column,
 *   reassigned or out of the sync scope) or that left the Project: its task is removed. It is a
 *   tombstone: tracked time is kept and comes back if the task comes back. A
 *   task with the timer running is never removed, only updated.
 * - An item that can't be read (odd data from GitHub) is skipped so it
 *   doesn't block the rest.
 */
export class PullGitHubProject {
	constructor(
		private readonly github: GitHubPort,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly factory: TaskFactory,
		private readonly timeSync: TimeSyncStateStore,
		private readonly remoteFields: RemoteFieldsStore,
		private readonly account: GitHubConnectionStore,
		private readonly clock: ClockPort,
		private readonly itemOrder: ProjectItemOrderStore,
		private readonly iterations: ProjectIterationsStore,
		private readonly descriptions: DescriptionEditsStore,
		private readonly scopes: SyncScopeStore
	) {}

	async execute(configId: string): AsyncResult<PullSummary, PullError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const account = await this.account.load();
		if (account.isErr()) return err(account.error);
		if (account.value === null) return err(new GitHubNotConnectedError());

		const refreshed = await this.refreshFields(config.value);
		if (refreshed.isErr()) return err(refreshed.error);

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		// Local state of this Project, read in one go: a large Project has hundreds of items that
		// aren't yours, and querying the database for each one (a round trip to Rust) was the slowest part.
		const imported = await this.tasks.findMatching(new ByProjectConfigSpec(config.value.id.value));
		if (imported.isErr()) return err(imported.error);
		const ids = imported.value.map((t) => t.id);
		const references = await this.remoteFields.load(ids);
		if (references.isErr()) return err(references.error);
		const timeStates = await this.timeSync.load(ids);
		if (timeStates.isErr()) return err(timeStates.error);
		const descriptions = await this.descriptions.load(ids);
		if (descriptions.isErr()) return err(descriptions.error);
		const scope = await this.scopes.load();
		if (scope.isErr()) return err(scope.error);
		const context: PullContext = {
			config: refreshed.value,
			viewerLogin: account.value.login,
			scope: scope.value,
			runningTaskId: running.value?.taskId.value ?? null,
			byIssue: new Map(imported.value.flatMap((t) => (t.github === null ? [] : [[issueKey(t.github.issue.repository.slug, t.github.issue.number.value), t] as const]))),
			references: references.value,
			withTimeState: new Set(timeStates.value.keys()),
			descriptions: descriptions.value,
			descriptionEdits: []
		};

		// Details (labels, PRs, checks) are fetched only for what gets imported or updated: the rest
		// of the Project is only needed to know what is still in it and what stopped passing the filter.
		const items = await this.github.projectItems(config.value.project.nodeId, (item) => {
			const local = context.byIssue.get(issueKey(item.issue.repository, item.issue.number)) ?? null;
			const known = local !== null;
			// The task with the running timer is kept even if it stops passing the filter; it keeps updating.
			if (local !== null && local.id.value === context.runningTaskId) return true;
			const admitted = context.scope.includes(item.issue.repository) && context.config.admitsForImport(
				{ assignees: item.issue.assignees, statusOptionId: item.singleSelectValues[context.config.fieldMapping.statusFieldId] ?? null },
				context.viewerLogin
			);
			return admitted && (known || !item.issue.closed);
		});
		if (items.isErr()) return err(items.error);
		if (items.value === null) return err(new NotFoundError('GitHubProject', config.value.project.nodeId));

		// Card order on GitHub (the list comes by position); written only when it changes.
		const order = items.value.map((i) => i.itemId);
		const savedOrder = await this.itemOrder.load(configId);
		if (savedOrder.isErr()) return err(savedOrder.error);
		if (JSON.stringify(savedOrder.value) !== JSON.stringify(order)) {
			const written = await this.itemOrder.save(configId, order);
			if (written.isErr()) return err(written.error);
		}

		const counts = { created: 0, updated: 0, removed: 0, skipped: 0, unchanged: 0 };
		const seenIssues = new Set<string>();
		for (const item of items.value) {
			const outcome = await this.pullItem(context, item);
			if (outcome.isErr()) return err(outcome.error);
			seenIssues.add(issueKey(item.issue.repository, item.issue.number));
			counts[outcome.value]++;
		}

		// Tasks of the Project whose item is no longer in it.
		for (const task of imported.value) {
			const issue = task.github?.issue;
			if (issue === undefined || seenIssues.has(issueKey(issue.repository.slug, issue.number.value))) continue;
			if (task.id.value === context.runningTaskId) continue;
			const removed = await this.tasks.remove(task.remove('left the project', this.clock.now()));
			if (removed.isErr()) return err(removed.error);
			counts.removed++;
		}

		const edits = context.descriptionEdits;
		const savedEdits = await this.descriptions.save(edits.map((e) => e.edit));
		if (savedEdits.isErr()) return err(savedEdits.error);
		const descriptionChanges = edits.flatMap(({ edit, item }) =>
			edit.unread ? [{ taskId: edit.taskId, reference: `${item.issue.repository}#${item.issue.number}`, title: item.issue.title, editor: edit.editor }] : []
		);

		const { created, updated, removed, skipped } = counts;
		const pulledAt = this.clock.now();
		const saved = await this.configs.update(refreshed.value.markPulled(pulledAt, { created, updated, removed }));
		if (saved.isErr()) return err(saved.error);
		return ok({ created, updated, removed, skipped, descriptionChanges, pulledAt });
	}

	/**
	 * Columns were stored when the Project was configured. If someone later adds,
	 * renames or removes Status options, the current ones replace them; otherwise
	 * an issue moved to a new option would not change column here. The sprints
	 * (iterations) are stored too, for the week screen.
	 */
	private async refreshFields(config: GitHubProjectConfig): AsyncResult<GitHubProjectConfig, PullError> {
		const fields = await this.github.projectFields(config.project.nodeId);
		if (fields.isErr()) return err(fields.error);
		const stored = await this.iterations.replace(config.id.value, fields.value?.iterations ?? []);
		if (stored.isErr()) return err(stored.error);
		const status = fields.value?.singleSelectFields.find((f) => f.id === config.fieldMapping.statusFieldId);
		if (status === undefined || status.options.length === 0) return ok(config);
		const columns = combineAll(status.options.map((o) => KanbanColumn.of(o.id, o.name)));
		if (columns.isErr()) return ok(config);
		const refreshed = config.refreshColumns(columns.value, this.clock.now()).unwrapOr(config);
		// Priority options can change on GitHub too; if the field disappears, it stops being used.
		if (refreshed.priority.fieldId === null) return ok(refreshed);
		const priority = fields.value?.singleSelectFields.find((f) => f.id === refreshed.priority.fieldId);
		const options = priority === undefined || priority.options.length === 0 ? null : { fieldId: priority.id, options: priority.options.map((o) => ({ id: o.id, name: o.name })) };
		return ok(refreshed.configurePriority(options, this.clock.now()).unwrapOr(refreshed));
	}

	private async pullItem(context: PullContext, item: GitHubProjectItem): AsyncResult<Outcome, StorageError | NotFoundError> {
		const { config, viewerLogin, runningTaskId } = context;
		const remote = readItem(config, item);
		if (remote.isErr()) return ok('skipped');
		const { link, title, statusOptionId } = remote.value;
		const admitted = context.scope.includes(item.issue.repository) && config.admitsForImport({ assignees: item.issue.assignees, statusOptionId }, viewerLogin);

		// A task of this Project is already loaded; any other is only looked up if the item would be imported (most aren't).
		const known = context.byIssue.get(issueKey(item.issue.repository, item.issue.number)) ?? null;
		const existing = known !== null || !admitted ? ok<Task | null, StorageError>(known) : await this.tasks.findByIssue(link.issue);
		if (existing.isErr()) return err(existing.error);

		// Without details the only possible decision is removing it (it no longer passes the filter);
		// updating it with empty labels and PRs would wipe them.
		if (!item.detailed) {
			if (existing.value !== null && !admitted && existing.value.id.value !== runningTaskId) {
				const removed = await this.tasks.remove(existing.value.remove('filtered out', this.clock.now()));
				return removed.isErr() ? err(removed.error) : ok('removed');
			}
			return ok(existing.value === null ? 'skipped' : 'unchanged');
		}

		if (existing.value !== null && !admitted && existing.value.id.value !== runningTaskId) {
			const removed = await this.tasks.remove(existing.value.remove('filtered out', this.clock.now()));
			return removed.isErr() ? err(removed.error) : ok('removed');
		}

		if (existing.value === null) {
			if (item.issue.closed || !admitted) return ok('skipped');
			const removed = await this.tasks.findRemovedByIssue(link.issue);
			if (removed.isErr()) return err(removed.error);
			if (removed.value !== null) {
				const now = this.clock.now();
				// A returning task takes whatever GitHub says: the local state predates its removal.
				const restored = applyRemote(removed.value.restore(now), remote.value, config, false, null, now);
				const saved = await this.tasks.restore(restored);
				if (saved.isErr()) return err(saved.error);
				return this.afterSave(context, item, remote.value, restored.id, 'created');
			}
			const created = this.factory.createFromIssue({
				link,
				title: title.value,
				column: config.columnFor(statusOptionId),
				estimate: remote.value.estimate,
				closed: false,
				details: remote.value.details
			});
			if (created.isErr()) return ok('skipped');
			const now = this.clock.now();
			const withPrs = remote.value.pullRequests.reduce((t, pr) => t.linkPullRequest(pr, now).unwrapOr(t), created.value);
			const level = config.priorityLevelOf(remote.value.priorityOptionId);
			const priority = level === null ? null : TaskPriority.of(level);
			const task = priority !== null && priority.isOk() ? withPrs.prioritize(priority.value, now) : withPrs;
			const saved = await this.tasks.create(task);
			if (saved.isErr()) return err(saved.error);
			return this.afterSave(context, item, remote.value, task.id, 'created');
		}

		const next = applyRemote(existing.value, remote.value, config, item.issue.closed, context.references.get(existing.value.id.value) ?? null, this.clock.now());
		if (next !== existing.value) {
			// If the user changed it meanwhile (e.g. just completed it), don't overwrite it:
			// the next sync reconciles it with whatever is there then.
			const saved = await this.tasks.updateIfUnchanged(next, existing.value.updatedAt);
			if (saved.isErr()) return err(saved.error);
			if (!saved.value) return ok('skipped');
		}
		return this.afterSave(context, item, remote.value, next.id, next === existing.value ? 'unchanged' : 'updated');
	}

	/**
	 * After saving the task: GitHub's column and estimate become the
	 * reconciliation reference, and the time baseline is recorded if missing.
	 */
	private async afterSave(context: PullContext, item: GitHubProjectItem, remote: RemoteIssue, taskId: TaskId, outcome: Outcome): AsyncResult<Outcome, StorageError> {
		const next: RemoteFields = {
			statusOptionId: remote.statusOptionId,
			estimateMinutes: remote.estimate?.minutes ?? null,
			issueClosed: item.issue.closed,
			priorityOptionId: remote.priorityOptionId
		};
		const previous = context.references.get(taskId.value);
		// Written only on change, so a sync with no changes does no writes.
		const same =
			previous !== undefined &&
			previous.statusOptionId === next.statusOptionId &&
			previous.estimateMinutes === next.estimateMinutes &&
			previous.issueClosed === next.issueClosed &&
			previous.priorityOptionId === next.priorityOptionId;
		if (!same) {
			const reference = await this.remoteFields.save(taskId, next, this.clock.now());
			if (reference.isErr()) return err(reference.error);
		}
		const edit = nextDescriptionEdit(
			context.descriptions.get(taskId.value),
			{ taskId: taskId.value, editedAtEpochMs: item.issue.descriptionEditedAtEpochMs, editor: item.issue.descriptionEditor },
			context.viewerLogin
		);
		if (edit !== null) context.descriptionEdits.push({ edit, item });
		if (context.withTimeState.has(taskId.value)) return ok(outcome);
		return this.withBaseline(context.config, item, taskId, outcome);
	}

	/**
	 * The first time Nexus sees the task in a Project with a time field, it
	 * records what that field already held on GitHub as the baseline. Later
	 * calls do nothing: from then on Nexus writes the field.
	 */
	private async withBaseline(
		config: GitHubProjectConfig,
		item: GitHubProjectItem,
		taskId: TaskId,
		outcome: Outcome
	): AsyncResult<Outcome, StorageError> {
		const fieldId = config.fieldMapping.timeSpentFieldId;
		if (fieldId === null) return ok(outcome);
		const remote = item.numberValues[fieldId];
		const minutes =
			remote === undefined
				? 0
				: TimeSyncPolicy.create(config.timeSync)
						.map((policy) => policy.fromFieldValue(remote))
						.unwrapOr(0);
		const saved = await this.timeSync.recordBaseline(taskId, minutes);
		return saved.isErr() ? err(saved.error) : ok(outcome);
	}
}

type Outcome = 'created' | 'updated' | 'removed' | 'skipped' | 'unchanged';

interface PullContext {
	readonly scope: SyncScope;
	readonly config: GitHubProjectConfig;
	readonly viewerLogin: string;
	/** Task with the running timer: never removed by a pull. */
	readonly runningTaskId: string | null;
	/** Tasks of this Project, by issue (`issueKey`). */
	readonly byIssue: ReadonlyMap<string, Task>;
	/** Reconciliation references of those tasks. */
	readonly references: ReadonlyMap<string, RemoteFields>;
	/** Tasks that already have a time state (their baseline is recorded). */
	readonly withTimeState: ReadonlySet<string>;
	readonly descriptions: ReadonlyMap<string, DescriptionEdit>;
	/** Found during the pull; written together at the end. */
	readonly descriptionEdits: { readonly edit: DescriptionEdit; readonly item: GitHubProjectItem }[];
}

/** Issue key with a case-insensitive repository, as GitHub treats it. */
function issueKey(repository: string, number: number): string {
	return `${repository.toLowerCase()}#${number}`;
}

interface RemoteIssue {
	readonly link: GitHubLink;
	readonly title: TaskTitle;
	readonly statusOptionId: string | null;
	/** Priority field option; `null` if unset or the Project has no priority field. */
	readonly priorityOptionId: string | null;
	/** `false`: the Project maps no estimate field and the local estimate is left alone. */
	readonly estimateMapped: boolean;
	readonly estimate: DurationMinutes | null;
	/** PRs that will close the issue; those that fail validation are dropped. */
	readonly pullRequests: readonly LinkedPullRequest[];
	/** Labels, assignees and comments; if GitHub returns something odd, they are left out. */
	readonly details: IssueDetails;
}

function readItem(config: GitHubProjectConfig, item: GitHubProjectItem): Result<RemoteIssue, ValidationError> {
	const issue = GitHubIssueId.of({ repository: item.issue.repository, number: item.issue.number, nodeId: item.issue.nodeId });
	if (issue.isErr()) return err(issue.error);
	const link = GitHubLink.of(issue.value, item.itemId, config.id.value);
	if (link.isErr()) return err(link.error);
	const title = TaskTitle.of(item.issue.title);
	if (title.isErr()) return err(title.error);
	const { statusFieldId, estimateFieldId } = config.fieldMapping;
	return ok({
		link: link.value,
		title: title.value,
		statusOptionId: item.singleSelectValues[statusFieldId] ?? null,
		priorityOptionId: config.priority.fieldId === null ? null : (item.singleSelectValues[config.priority.fieldId] ?? null),
		pullRequests: item.issue.pullRequests.flatMap((pr) => {
			const linked = combine([PullRequestRef.of(pr.repository, pr.number), Instant.fromEpochMs(pr.updatedAtEpochMs)]).andThen(
				([ref, remoteUpdatedAt]) =>
					LinkedPullRequest.create({
						ref,
						nodeId: pr.nodeId,
						title: pr.title,
						url: pr.url,
						state: pr.state,
						remoteUpdatedAt,
						branch: pr.branch,
						checks: pr.checks
					})
			);
			return linked.isOk() ? [linked.value] : [];
		}),
		details: IssueDetails.of({
			labels: item.issue.labels,
			assignees: item.issue.assignees,
			commentCount: item.issue.commentCount,
			// Column, priority and estimate have their own properties; the rest is shown as is.
			fields: item.fieldValues
				.filter((f) => f.fieldId !== statusFieldId && f.fieldId !== estimateFieldId && f.fieldId !== config.priority.fieldId)
				.map(({ name, value }) => ({ name, value }))
		}).unwrapOr(IssueDetails.NONE),
		estimateMapped: estimateFieldId !== null,
		estimate: estimateFieldId === null ? null : toMinutes(item.numberValues[estimateFieldId], config.timeSync.fieldUnit)
	});
}

/** Number field value in minutes; empty or invalid (negative) means "not estimated". */
function toMinutes(value: number | undefined, unit: 'hours' | 'minutes'): DurationMinutes | null {
	if (value === undefined) return null;
	const minutes = DurationMinutes.of(Math.round(unit === 'hours' ? value * 60 : value));
	return minutes.isOk() ? minutes.value : null;
}

/**
 * Applies what GitHub says to the task. Returns the same instance if nothing changes.
 *
 * Column and estimate are reconciled three ways against `reference`, the last
 * values GitHub and Nexus agreed on. If GitHub changed since the reference (or
 * there is no reference), GitHub wins. Otherwise the local value is kept: it
 * may be a change made in Nexus that is still to be pushed.
 */
function applyRemote(
	task: Task,
	remote: RemoteIssue,
	config: GitHubProjectConfig,
	closed: boolean,
	reference: RemoteFields | null,
	at: Instant
): Task {
	let next = task.relink(remote.link, at).unwrapOr(task);
	next = next.rename(remote.title, at);
	const remoteEstimateMinutes = remote.estimate?.minutes ?? null;
	const columnChangedInGitHub = reference === null || reference.statusOptionId !== remote.statusOptionId;
	const estimateChangedInGitHub = reference === null || reference.estimateMinutes !== remoteEstimateMinutes;
	const column = config.columnFor(remote.statusOptionId);
	if (column !== null && columnChangedInGitHub) next = next.moveToColumn(column, at).unwrapOr(next);
	// The local column still exists but GitHub renamed it.
	const renamed = next.kanbanColumn === null ? null : config.columnFor(next.kanbanColumn.optionId);
	if (renamed !== null && renamed.name !== next.kanbanColumn?.name) next = next.moveToColumn(renamed, at).unwrapOr(next);
	if (remote.estimateMapped && estimateChangedInGitHub) next = next.estimateAs(remote.estimate, at);
	// Priority from the Project field (P0, P1…), also three-way.
	if (config.priority.fieldId !== null && (reference === null || reference.priorityOptionId !== remote.priorityOptionId)) {
		const level = config.priorityLevelOf(remote.priorityOptionId) ?? 'none';
		const priority = TaskPriority.of(level);
		if (priority.isOk()) next = next.prioritize(priority.value, at);
	}
	next = next.withIssueDetails(remote.details, at);
	for (const pr of remote.pullRequests) next = next.linkPullRequest(pr, at).unwrapOr(next);
	for (const pr of next.linkedPullRequests) {
		if (!remote.pullRequests.some((r) => r.equals(pr))) next = next.unlinkPullRequest(pr.ref, at);
	}
	if (closed && !next.isCompleted) next = next.complete(at).unwrapOr(next);
	// Completed in Nexus with the issue open is the normal case (completing doesn't close the issue). It is
	// only reopened if the issue was reopened on GitHub or moved to another column since they last agreed.
	const reopenedInGitHub = reference !== null && (reference.issueClosed === true || reference.statusOptionId !== remote.statusOptionId);
	if (!closed && next.isCompleted && reopenedInGitHub) next = next.reopen(at).unwrapOr(next);
	return next;
}
