import type { GitHubConnectionStore } from '../ports/github-connection-store';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import { ByProjectConfigSpec } from '../../domain/task/task-specifications';
import type { TaskRepository } from '../../domain/task/task-repository';
import { combineAll, err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, ValidationError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { KanbanColumn } from '../../domain/task/kanban-column';
import type { TimeFieldUnit } from '../../domain/timetracking/time-sync-policy';
import { ProjectAlreadyConfiguredError } from '../../domain/project/errors';
import {
	GitHubProjectConfig,
	type ProjectFieldMapping,
	type ProjectImportFilter
} from '../../domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { ProjectConfigId } from '../../domain/project/project-config-id';
import { parseProjectUrl } from '../../domain/project/project-url';
import type { SyncScopeStore } from '../ports/sync-scope';
import type { GitHubError, GitHubPort, GitHubProjectFields, GitHubProjectListing, GitHubProjectSummary } from '../ports/github';

/**
 * Open Projects the token can see within the sync scope, by owner and number, plus the owners whose
 * Projects could not be read (to warn about a missing permission).
 */
export class ListGitHubProjects {
	constructor(
		private readonly github: GitHubPort,
		private readonly scopes: SyncScopeStore
	) {}

	async execute(): AsyncResult<GitHubProjectListing, GitHubError | StorageError> {
		const scope = await this.scopes.load();
		if (scope.isErr()) return err(scope.error);
		const listing = await this.github.listProjects();
		return listing.map(({ projects, inaccessibleOwners }) => ({
			projects: projects
				.filter((p) => !p.closed && scope.value.includesOwner(p.ownerLogin))
				.toSorted((a, b) => a.ownerLogin.localeCompare(b.ownerLogin) || a.number - b.number),
			inaccessibleOwners: inaccessibleOwners.filter((o) => scope.value.includesOwner(o)).toSorted((a, b) => a.localeCompare(b))
		}));
	}
}

/**
 * Finds a Project by the URL the user copies from the browser. Needed when the
 * list doesn't include it, e.g. a fine-grained token owned by the
 * organization, which doesn't show up among the user's organizations.
 */
export class FindGitHubProjectByUrl {
	constructor(private readonly github: GitHubPort) {}

	async execute(url: string): AsyncResult<GitHubProjectSummary, ValidationError | NotFoundError | GitHubError> {
		const locator = parseProjectUrl(url);
		if (locator.isErr()) return err(locator.error);
		const { ownerType, ownerLogin, number } = locator.value;
		const found = await this.github.findProject(ownerType, ownerLogin, number);
		if (found.isErr()) return err(found.error);
		if (found.value === null) return err(new NotFoundError('GitHubProject', `${ownerLogin}#${number}`));
		return ok(found.value);
	}
}

export interface ProjectFieldsView {
	readonly fields: GitHubProjectFields;
	/** Mapping suggested from field names; the UI uses it as the initial value. */
	readonly suggested: ProjectFieldMapping | null;
}

/** A Project's custom fields to pick the mapping from, with a suggestion based on names. */
export class GetGitHubProjectFields {
	constructor(private readonly github: GitHubPort) {}

	async execute(projectNodeId: string): AsyncResult<ProjectFieldsView, GitHubError | NotFoundError> {
		const fields = await this.github.projectFields(projectNodeId);
		if (fields.isErr()) return err(fields.error);
		if (fields.value === null) return err(new NotFoundError('GitHubProject', projectNodeId));
		return ok({ fields: fields.value, suggested: suggestMapping(fields.value) });
	}
}

export interface AddGitHubProjectInput {
	readonly projectNodeId: string;
	readonly statusFieldId: string;
	readonly estimateFieldId: string | null;
	readonly timeSpentFieldId: string | null;
	readonly timeFieldUnit: TimeFieldUnit;
	readonly importFilter: ProjectImportFilter;
}

export type AddGitHubProjectError =
	| ValidationError
	| NotFoundError
	| ProjectAlreadyConfiguredError
	| GitHubError
	| StorageError;

/**
 * Starts following a Project v2. Re-reads its fields from GitHub to check the
 * mapping points at fields that exist and have the right type, and copies the
 * Status options as Kanban columns.
 */
export class AddGitHubProject {
	constructor(
		private readonly github: GitHubPort,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly ids: IdGeneratorPort,
		private readonly clock: ClockPort
	) {}

	async execute(input: AddGitHubProjectInput): AsyncResult<GitHubProjectConfig, AddGitHubProjectError> {
		const existing = await this.configs.findByProjectNodeId(input.projectNodeId);
		if (existing.isErr()) return err(existing.error);
		if (existing.value !== null) return err(new ProjectAlreadyConfiguredError(input.projectNodeId));

		const fetched = await this.github.projectFields(input.projectNodeId);
		if (fetched.isErr()) return err(fetched.error);
		const fields = fetched.value;
		if (fields === null) return err(new NotFoundError('GitHubProject', input.projectNodeId));

		const status = fields.singleSelectFields.find((f) => f.id === input.statusFieldId);
		if (status === undefined) {
			return err(new ValidationError('fieldMapping.statusFieldId', 'is not a single-select field of this project'));
		}
		const numberIds = new Set(fields.numberFields.map((f) => f.id));
		for (const [name, id] of [
			['fieldMapping.estimateFieldId', input.estimateFieldId],
			['fieldMapping.timeSpentFieldId', input.timeSpentFieldId]
		] as const) {
			if (id !== null && !numberIds.has(id)) return err(new ValidationError(name, 'is not a number field of this project'));
		}

		const built = combineAll(status.options.map((o) => KanbanColumn.of(o.id, o.name)))
			.andThen((columns) => ProjectConfigId.of(this.ids.next()).map((id) => ({ id, columns })))
			.andThen(({ id, columns }) =>
				GitHubProjectConfig.configure({
					id,
					project: {
						nodeId: fields.project.nodeId,
						ownerLogin: fields.project.ownerLogin,
						ownerType: fields.project.ownerType,
						number: fields.project.number,
						title: fields.project.title
					},
					fieldMapping: {
						statusFieldId: input.statusFieldId,
						estimateFieldId: input.estimateFieldId,
						timeSpentFieldId: input.timeSpentFieldId
					},
					columns,
					importFilter: input.importFilter,
					timeFieldUnit: input.timeFieldUnit,
					priority: priorityFieldOf(fields, input.statusFieldId),
					at: this.clock.now()
				})
			);
		if (built.isErr()) return err(built.error);

		const saved = await this.configs.create(built.value);
		return saved.isErr() ? err(saved.error) : ok(built.value.clearEvents());
	}
}

/** Projects Nexus follows, without calling GitHub. */
export class ListConfiguredProjects {
	constructor(private readonly configs: GitHubProjectConfigRepository) {}

	execute(): AsyncResult<readonly GitHubProjectConfig[], StorageError> {
		return this.configs.findAll();
	}
}

/** Changes which Project items are imported as tasks. */
export class ChangeProjectImportFilter {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort,
		private readonly tasks: TaskRepository,
		private readonly timeEntries: TimeEntryRepository,
		private readonly account: GitHubConnectionStore
	) {}

	/**
	 * Saves the filter and applies it to imported tasks right away: those that no
	 * longer pass (e.g. in a column that is now excluded) are removed without
	 * waiting for the next pull, except the one with the running timer. Those
	 * that would now pass but are missing arrive with the pull.
	 */
	async execute(
		configId: string,
		filter: ProjectImportFilter
	): AsyncResult<GitHubProjectConfig, ValidationError | NotFoundError | StorageError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const changed = config.value.changeImportFilter(filter, this.clock.now());
		if (changed.isErr()) return err(changed.error);
		if (changed.value === config.value) return ok(config.value);
		const saved = await this.configs.update(changed.value);
		if (saved.isErr()) return err(saved.error);

		const account = await this.account.load();
		if (account.isErr()) return err(account.error);
		const viewer = account.value?.login ?? null;
		const imported = await this.tasks.findMatching(new ByProjectConfigSpec(configId));
		if (imported.isErr()) return err(imported.error);
		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		for (const task of imported.value) {
			if (task.isCompleted || task.id.value === running.value?.taskId.value) continue;
			const { onlyAssignedToMe, excludedColumnOptionIds } = changed.value.importFilter;
			const optionId = task.kanbanColumn?.optionId ?? null;
			const columnOk = optionId === null || !excludedColumnOptionIds.includes(optionId);
			// Without an account there is no "me" to match, so only the columns count.
			const mineOk = !onlyAssignedToMe || viewer === null || task.details.assignees.some((a) => a.toLowerCase() === viewer.toLowerCase());
			if (columnOk && mineOk) continue;
			const removed = await this.tasks.remove(task.remove('filtered out', this.clock.now()));
			if (removed.isErr()) return err(removed.error);
		}
		return ok(changed.value.clearEvents());
	}
}

/** Stops following a Project. Its issues' tasks are kept, without a Kanban column. */
export class RemoveGitHubProject {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string): AsyncResult<void, ValidationError | NotFoundError | StorageError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		return this.configs.delete(config.value.remove(this.clock.now()));
	}
}

export async function loadConfig(
	configs: GitHubProjectConfigRepository,
	configId: string
): AsyncResult<GitHubProjectConfig, ValidationError | NotFoundError | StorageError> {
	const id = ProjectConfigId.of(configId);
	if (id.isErr()) return err(id.error);
	const found = await configs.findById(id.value);
	if (found.isErr()) return err(found.error);
	return found.value === null ? err(new NotFoundError('GitHubProjectConfig', configId)) : ok(found.value);
}

const ESTIMATE_RE = /estimat|estimación|story points?|^points?$/i;
const TIME_SPENT_RE = /time spent|spent|tiempo|logged|tracked/i;

function suggestMapping(fields: GitHubProjectFields): ProjectFieldMapping | null {
	const selects = fields.singleSelectFields;
	const status = selects.find((f) => /^status$/i.test(f.name.trim())) ?? selects[0];
	if (status === undefined) return null;
	const estimate = fields.numberFields.find((f) => ESTIMATE_RE.test(f.name)) ?? null;
	const timeSpent = fields.numberFields.find((f) => f !== estimate && TIME_SPENT_RE.test(f.name)) ?? null;
	return { statusFieldId: status.id, estimateFieldId: estimate?.id ?? null, timeSpentFieldId: timeSpent?.id ?? null };
}

/** Single-select field that looks like a priority (Priority, Prioridad…), if any, with its options. */
export function priorityFieldOf(
	fields: GitHubProjectFields,
	statusFieldId: string
): { fieldId: string; options: readonly { id: string; name: string }[] } | null {
	const field = fields.singleSelectFields.find((f) => f.id !== statusFieldId && /^priori/i.test(f.name.trim()) && f.options.length > 0);
	return field === undefined ? null : { fieldId: field.id, options: field.options.map((o) => ({ id: o.id, name: o.name })) };
}

/** Sets a Project's priority field (or none). The options are read from GitHub. */
export class ConfigureProjectPriority {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly github: GitHubPort,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string, fieldId: string | null): AsyncResult<GitHubProjectConfig, ValidationError | NotFoundError | StorageError | GitHubError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		let priority: { fieldId: string; options: readonly { id: string; name: string }[] } | null = null;
		if (fieldId !== null) {
			const fields = await this.github.projectFields(config.value.project.nodeId);
			if (fields.isErr()) return err(fields.error);
			const field = fields.value?.singleSelectFields.find((f) => f.id === fieldId);
			if (field === undefined) return err(new ValidationError('priority.fieldId', 'is not a single-select field of this project'));
			priority = { fieldId, options: field.options.map((o) => ({ id: o.id, name: o.name })) };
		}
		const changed = config.value.configurePriority(priority, this.clock.now());
		if (changed.isErr()) return err(changed.error);
		if (changed.value === config.value) return ok(config.value);
		const saved = await this.configs.update(changed.value);
		return saved.isErr() ? err(saved.error) : ok(changed.value.clearEvents());
	}
}
