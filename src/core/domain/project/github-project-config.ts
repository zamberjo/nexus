import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { Entity } from '../../shared/entity';
import type { Instant } from '../../shared/time';
import type { KanbanColumn } from '../task/kanban-column';
import type { PriorityLevel } from '../task/task-priority';
import { TimeSyncPolicy, type TimeFieldUnit, type TimeSyncPolicyConfig } from '../timetracking/time-sync-policy';
import { PROJECT_CONFIG_AGGREGATE, type GitHubProjectConfigEvent } from './events';
import type { ProjectConfigId } from './project-config-id';

export type ProjectOwnerType = 'organization' | 'user';

/** Which GitHub Project v2 this is: the data that identifies and displays the board. */
export interface GitHubProjectRef {
	readonly nodeId: string;
	readonly ownerLogin: string;
	readonly ownerType: ProjectOwnerType;
	readonly number: number;
	readonly title: string;
}

/**
 * Which project custom field stands for each Nexus concept. `Status` is
 * required because its options are the Kanban columns; estimate and logged
 * time are optional (`null`: not synced).
 */
export interface ProjectFieldMapping {
	readonly statusFieldId: string;
	readonly estimateFieldId: string | null;
	readonly timeSpentFieldId: string | null;
}

/**
 * Which project items become Nexus tasks on pull. It only decides creation:
 * an existing task keeps updating even if its item stops passing the filter
 * (e.g. when moved to Done).
 */
export interface ProjectImportFilter {
	/** Only issues assigned to the token's owner, like `assignee:@me` on GitHub. */
	readonly onlyAssignedToMe: boolean;
	/** Status options whose items are not imported (Backlog, Done...). */
	readonly excludedColumnOptionIds: readonly string[];
}

/**
 * Project workflow: which column (Status option) a task moves to at each
 * step. `null`: that step doesn't move it.
 */
export interface ProjectWorkflow {
	/** When its timer starts, if it is in a column before this one. */
	readonly onStartTimerOptionId: string | null;
	/** When it is completed in Nexus. */
	readonly onCompleteOptionId: string | null;
	/** When a completed task is reopened in Nexus. */
	readonly onReopenOptionId: string | null;
}

/** An option of the project's priority field, with its Nexus level. */
export interface PriorityOption {
	readonly optionId: string;
	/** Its name on GitHub (P0, P1…): what the app shows. */
	readonly name: string;
	readonly level: PriorityLevel;
}

/** The project's priority field. `fieldId: null`: there is none (priority is local only). */
export interface ProjectPriority {
	readonly fieldId: string | null;
	/** In GitHub's order: the first is the highest priority. */
	readonly options: readonly PriorityOption[];
}

/**
 * Level of each option by its position: the first (P0) is urgent, the second
 * high, the third medium and the rest low. That way P0/P1/P2,
 * Critical/High/Low or Alta/Media/Baja all read the same.
 */
export function priorityOptionsInOrder(options: readonly { readonly id: string; readonly name: string }[]): PriorityOption[] {
	const levels: PriorityLevel[] = ['urgent', 'high', 'medium'];
	return options.map((o, i) => ({ optionId: o.id, name: o.name, level: levels[i] ?? 'low' }));
}

/** What the filter needs to know about a project item. */
export interface ImportCandidate {
	readonly assignees: readonly string[];
	readonly statusOptionId: string | null;
}

export interface GitHubProjectConfigProps {
	readonly id: ProjectConfigId;
	readonly project: GitHubProjectRef;
	readonly fieldMapping: ProjectFieldMapping;
	/** Status field options, in GitHub's order. */
	readonly columns: readonly KanbanColumn[];
	readonly importFilter: ProjectImportFilter;
	readonly timeSync: TimeSyncPolicyConfig;
	readonly workflow: ProjectWorkflow;
	readonly priority: ProjectPriority;
	readonly postSummaryComment: boolean;
	/** Last full pull from GitHub; `null`: never synced. */
	readonly lastPulledAt: Instant | null;
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

export interface ConfigureProjectInput {
	readonly id: ProjectConfigId;
	readonly project: GitHubProjectRef;
	readonly fieldMapping: ProjectFieldMapping;
	readonly columns: readonly KanbanColumn[];
	readonly importFilter: ProjectImportFilter;
	readonly timeFieldUnit: TimeFieldUnit;
	/** Priority field and its options; `null`: no priority. */
	readonly priority?: { readonly fieldId: string; readonly options: readonly { readonly id: string; readonly name: string }[] } | null;
	readonly at: Instant;
}

/**
 * A GitHub Project v2 that Nexus follows: which board it is, how its custom
 * fields are read and how logged time is uploaded. Tasks from its issues
 * reference it by `id`.
 */
export class GitHubProjectConfig extends Entity<ProjectConfigId> {
	private constructor(
		private readonly props: GitHubProjectConfigProps,
		readonly domainEvents: readonly GitHubProjectConfigEvent[]
	) {
		super();
	}

	/** Adds a project with the default time policy (only the field's unit changes). */
	static configure(input: ConfigureProjectInput): Result<GitHubProjectConfig, ValidationError> {
		const inProgress = inProgressColumn(input.columns);
		const props: GitHubProjectConfigProps = {
			id: input.id,
			project: input.project,
			fieldMapping: input.fieldMapping,
			columns: input.columns,
			importFilter: input.importFilter,
			timeSync: { ...TimeSyncPolicy.DEFAULT_CONFIG, fieldUnit: input.timeFieldUnit },
			workflow: { onStartTimerOptionId: inProgress, onCompleteOptionId: null, onReopenOptionId: inProgress },
			priority:
				input.priority === undefined || input.priority === null
					? { fieldId: null, options: [] }
					: { fieldId: input.priority.fieldId, options: priorityOptionsInOrder(input.priority.options) },
			postSummaryComment: false,
			lastPulledAt: null,
			createdAt: input.at,
			updatedAt: input.at
		};
		return validate(props).map(
			(valid) =>
				new GitHubProjectConfig(valid, [
					{
						type: 'GitHubProjectConfigured',
						aggregateType: PROJECT_CONFIG_AGGREGATE,
						aggregateId: valid.id.value,
						occurredAt: input.at,
						payload: {
							projectNodeId: valid.project.nodeId,
							owner: valid.project.ownerLogin,
							number: valid.project.number,
							statusFieldId: valid.fieldMapping.statusFieldId,
							estimateFieldId: valid.fieldMapping.estimateFieldId,
							timeSpentFieldId: valid.fieldMapping.timeSpentFieldId,
							timeFieldUnit: valid.timeSync.fieldUnit,
							columnOptionIds: valid.columns.map((c) => c.optionId),
							onlyAssignedToMe: valid.importFilter.onlyAssignedToMe,
							excludedColumnOptionIds: valid.importFilter.excludedColumnOptionIds
						}
					}
				])
		);
	}

	static reconstitute(props: GitHubProjectConfigProps): Result<GitHubProjectConfig, ValidationError> {
		return validate(props).map((valid) => new GitHubProjectConfig(valid, []));
	}

	get id(): ProjectConfigId {
		return this.props.id;
	}
	get project(): GitHubProjectRef {
		return this.props.project;
	}
	get fieldMapping(): ProjectFieldMapping {
		return this.props.fieldMapping;
	}
	get columns(): readonly KanbanColumn[] {
		return this.props.columns;
	}
	get importFilter(): ProjectImportFilter {
		return this.props.importFilter;
	}
	get timeSync(): TimeSyncPolicyConfig {
		return this.props.timeSync;
	}
	get workflow(): ProjectWorkflow {
		return this.props.workflow;
	}
	get priority(): ProjectPriority {
		return this.props.priority;
	}

	/** Level of a priority field option; `null` if it isn't one of its options (or there is no field). */
	priorityLevelOf(optionId: string | null): PriorityLevel | null {
		return optionId === null ? null : (this.priority.options.find((o) => o.optionId === optionId)?.level ?? null);
	}

	/** The option that stands for a level on GitHub (the first with that level); `null` for "no priority" or if there is none. */
	priorityOptionFor(level: PriorityLevel): string | null {
		return this.priority.options.find((o) => o.level === level)?.optionId ?? null;
	}

	/**
	 * Picks (or clears, with `null`) the priority field and sets its current
	 * options. The pull also uses it to refresh the options.
	 */
	configurePriority(
		priority: { readonly fieldId: string; readonly options: readonly { readonly id: string; readonly name: string }[] } | null,
		at: Instant
	): Result<GitHubProjectConfig, ValidationError> {
		const next: ProjectPriority = priority === null ? { fieldId: null, options: [] } : { fieldId: priority.fieldId, options: priorityOptionsInOrder(priority.options) };
		const same =
			next.fieldId === this.priority.fieldId &&
			next.options.length === this.priority.options.length &&
			next.options.every((o, i) => o.optionId === this.priority.options[i]?.optionId && o.name === this.priority.options[i]?.name);
		if (same) return ok(this);
		return validate({ ...this.props, priority: next }).map(
			(valid) =>
				new GitHubProjectConfig({ ...valid, updatedAt: at }, [
					...this.domainEvents,
					{
						type: 'GitHubProjectPriorityChanged',
						aggregateType: PROJECT_CONFIG_AGGREGATE,
						aggregateId: this.id.value,
						occurredAt: at,
						payload: { priorityFieldId: next.fieldId, priorityOptionIds: next.options.map((o) => o.optionId), priorityNames: next.options.map((o) => o.name) }
					}
				])
		);
	}
	get postSummaryComment(): boolean {
		return this.props.postSummaryComment;
	}
	get lastPulledAt(): Instant | null {
		return this.props.lastPulledAt;
	}
	get createdAt(): Instant {
		return this.props.createdAt;
	}
	get updatedAt(): Instant {
		return this.props.updatedAt;
	}

	/** A column's position on the board; `-1` if it isn't from this project. */
	columnIndex(optionId: string | null): number {
		return optionId === null ? -1 : this.columns.findIndex((c) => c.optionId === optionId);
	}

	/**
	 * Changes the workflow and how time is uploaded (rounding and minimum
	 * change). Workflow columns must belong to the project.
	 */
	configureWorkflow(
		change: { readonly workflow: ProjectWorkflow; readonly roundingIncrementMinutes: number; readonly minimumDeltaMinutes: number },
		at: Instant
	): Result<GitHubProjectConfig, ValidationError> {
		const timeSync = { ...this.timeSync, roundingIncrementMinutes: change.roundingIncrementMinutes, minimumDeltaMinutes: change.minimumDeltaMinutes };
		const w = change.workflow;
		const same =
			w.onStartTimerOptionId === this.workflow.onStartTimerOptionId &&
			w.onCompleteOptionId === this.workflow.onCompleteOptionId &&
			w.onReopenOptionId === this.workflow.onReopenOptionId &&
			timeSync.roundingIncrementMinutes === this.timeSync.roundingIncrementMinutes &&
			timeSync.minimumDeltaMinutes === this.timeSync.minimumDeltaMinutes;
		if (same) return ok(this);
		return validate({ ...this.props, workflow: w, timeSync }).map(
			(valid) =>
				new GitHubProjectConfig({ ...valid, updatedAt: at }, [
					...this.domainEvents,
					{
						type: 'GitHubProjectWorkflowChanged',
						aggregateType: PROJECT_CONFIG_AGGREGATE,
						aggregateId: this.id.value,
						occurredAt: at,
						payload: {
							onStartTimerOptionId: w.onStartTimerOptionId,
							onCompleteOptionId: w.onCompleteOptionId,
							onReopenOptionId: w.onReopenOptionId,
							roundingIncrementMinutes: timeSync.roundingIncrementMinutes,
							minimumDeltaMinutes: timeSync.minimumDeltaMinutes
						}
					}
				])
		);
	}

	/** Kanban column for a Status option; `null` if GitHub has an option that isn't here. */
	columnFor(optionId: string | null): KanbanColumn | null {
		return optionId === null ? null : (this.columns.find((c) => c.optionId === optionId) ?? null);
	}

	/** Does this item become a new task? `viewerLogin` is the token's owner. */
	admitsForImport(candidate: ImportCandidate, viewerLogin: string): boolean {
		const { onlyAssignedToMe, excludedColumnOptionIds } = this.importFilter;
		if (onlyAssignedToMe && !candidate.assignees.some((a) => a.toLowerCase() === viewerLogin.toLowerCase())) return false;
		return candidate.statusOptionId === null || !excludedColumnOptionIds.includes(candidate.statusOptionId);
	}

	changeImportFilter(filter: ProjectImportFilter, at: Instant): Result<GitHubProjectConfig, ValidationError> {
		const same =
			filter.onlyAssignedToMe === this.importFilter.onlyAssignedToMe &&
			filter.excludedColumnOptionIds.length === this.importFilter.excludedColumnOptionIds.length &&
			filter.excludedColumnOptionIds.every((id) => this.importFilter.excludedColumnOptionIds.includes(id));
		if (same) return ok(this);
		return validate({ ...this.props, importFilter: filter }).map(
			(valid) =>
				new GitHubProjectConfig({ ...valid, updatedAt: at }, [
					...this.domainEvents,
					{
						type: 'GitHubProjectImportFilterChanged',
						aggregateType: PROJECT_CONFIG_AGGREGATE,
						aggregateId: this.id.value,
						occurredAt: at,
						payload: { onlyAssignedToMe: filter.onlyAssignedToMe, excludedColumnOptionIds: filter.excludedColumnOptionIds }
					}
				])
		);
	}

	/**
	 * Sets the columns the Status field has now on GitHub: new, renamed, removed
	 * or reordered options. Excluded columns that no longer exist drop out of
	 * the filter.
	 */
	refreshColumns(columns: readonly KanbanColumn[], at: Instant): Result<GitHubProjectConfig, ValidationError> {
		const same =
			columns.length === this.columns.length &&
			columns.every((c, i) => c.optionId === this.columns[i]?.optionId && c.name === this.columns[i]?.name);
		if (same) return ok(this);
		const optionIds = columns.map((c) => c.optionId);
		const importFilter = {
			...this.importFilter,
			excludedColumnOptionIds: this.importFilter.excludedColumnOptionIds.filter((id) => optionIds.includes(id))
		};
		const keep = (id: string | null) => (id !== null && optionIds.includes(id) ? id : null);
		const workflow = {
			onStartTimerOptionId: keep(this.workflow.onStartTimerOptionId),
			onCompleteOptionId: keep(this.workflow.onCompleteOptionId),
			onReopenOptionId: keep(this.workflow.onReopenOptionId)
		};
		return validate({ ...this.props, columns, importFilter, workflow }).map(
			(valid) =>
				new GitHubProjectConfig({ ...valid, updatedAt: at }, [
					...this.domainEvents,
					{
						type: 'GitHubProjectColumnsChanged',
						aggregateType: PROJECT_CONFIG_AGGREGATE,
						aggregateId: this.id.value,
						occurredAt: at,
						payload: { columnOptionIds: columns.map((c) => c.optionId), columnNames: columns.map((c) => c.name) }
					}
				])
		);
	}

	/** Records a full pull from GitHub. */
	markPulled(at: Instant, stats: { created: number; updated: number; removed: number }): GitHubProjectConfig {
		return new GitHubProjectConfig({ ...this.props, lastPulledAt: at, updatedAt: at }, [
			...this.domainEvents,
			{
				type: 'GitHubProjectPulled',
				aggregateType: PROJECT_CONFIG_AGGREGATE,
				aggregateId: this.id.value,
				occurredAt: at,
				payload: stats
			}
		]);
	}

	/** Stops following the project. The returned instance carries the event for the repository. */
	remove(at: Instant): GitHubProjectConfig {
		return new GitHubProjectConfig({ ...this.props, updatedAt: at }, [
			...this.domainEvents,
			{
				type: 'GitHubProjectRemoved',
				aggregateType: PROJECT_CONFIG_AGGREGATE,
				aggregateId: this.id.value,
				occurredAt: at,
				payload: { projectNodeId: this.project.nodeId }
			}
		]);
	}

	clearEvents(): GitHubProjectConfig {
		return this.domainEvents.length === 0 ? this : new GitHubProjectConfig(this.props, []);
	}
}

function validate(props: GitHubProjectConfigProps): Result<GitHubProjectConfigProps, ValidationError> {
	const { project, fieldMapping, columns } = props;
	if (project.nodeId.trim() === '') return invalid('project.nodeId', 'cannot be empty');
	if (project.ownerLogin.trim() === '') return invalid('project.ownerLogin', 'cannot be empty');
	if (!Number.isInteger(project.number) || project.number < 1) return invalid('project.number', 'must be a positive integer');
	if (fieldMapping.statusFieldId.trim() === '') return invalid('fieldMapping.statusFieldId', 'cannot be empty');
	for (const [field, id] of [
		['fieldMapping.estimateFieldId', fieldMapping.estimateFieldId],
		['fieldMapping.timeSpentFieldId', fieldMapping.timeSpentFieldId]
	] as const) {
		if (id === null) continue;
		if (id.trim() === '') return invalid(field, 'cannot be empty');
		if (id === fieldMapping.statusFieldId) return invalid(field, 'cannot be the Status field');
	}
	if (fieldMapping.estimateFieldId !== null && fieldMapping.estimateFieldId === fieldMapping.timeSpentFieldId) {
		return invalid('fieldMapping.timeSpentFieldId', 'cannot be the same field as the estimate');
	}
	if (columns.length === 0) return invalid('columns', 'the Status field needs at least one option');
	const optionIds = columns.map((c) => c.optionId);
	if (new Set(optionIds).size !== optionIds.length) return invalid('columns', 'contains duplicate options');
	const excluded = props.importFilter.excludedColumnOptionIds;
	if (excluded.some((id) => !optionIds.includes(id))) return invalid('importFilter.excludedColumnOptionIds', 'contains an option that is not a column');
	if (new Set(excluded).size !== excluded.length) return invalid('importFilter.excludedColumnOptionIds', 'contains duplicates');
	if (props.priority.fieldId !== null) {
		if (props.priority.fieldId === fieldMapping.statusFieldId) return invalid('priority.fieldId', 'cannot be the Status field');
		if (props.priority.options.length === 0) return invalid('priority.options', 'the priority field needs at least one option');
	}
	for (const [field, id] of [
		['workflow.onStartTimerOptionId', props.workflow.onStartTimerOptionId],
		['workflow.onCompleteOptionId', props.workflow.onCompleteOptionId],
		['workflow.onReopenOptionId', props.workflow.onReopenOptionId]
	] as const) {
		if (id !== null && !optionIds.includes(id)) return invalid(field, 'is not a column of this project');
	}
	return TimeSyncPolicy.create(props.timeSync).map(() => props);
}

function invalid(field: string, message: string): Result<never, ValidationError> {
	return err(new ValidationError(field, message));
}

/** The "in progress" column of a freshly configured board (In Progress, Doing, En curso…), if any. */
function inProgressColumn(columns: readonly KanbanColumn[]): string | null {
	return columns.find((c) => /in progress|doing|en curso|en progreso|wip/i.test(c.name))?.optionId ?? null;
}
