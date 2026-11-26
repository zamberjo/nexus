import { combineAll, err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, ValidationError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { KanbanColumn } from '../../domain/task/kanban-column';
import type { TimeFieldUnit } from '../../domain/timetracking/time-sync-policy';
import { ProjectAlreadyConfiguredError } from '../../domain/project/errors';
import { GitHubProjectConfig, type ProjectFieldMapping } from '../../domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { ProjectConfigId } from '../../domain/project/project-config-id';
import { parseProjectUrl } from '../../domain/project/project-url';
import type { GitHubError, GitHubPort, GitHubProjectFields, GitHubProjectListing, GitHubProjectSummary } from '../ports/github';

/**
 * Projects abiertos que el token puede ver, por dueño y número, y los dueños
 * cuyos Projects no ha podido leer (para avisar de que falta un permiso).
 */
export class ListGitHubProjects {
	constructor(private readonly github: GitHubPort) {}

	async execute(): AsyncResult<GitHubProjectListing, GitHubError> {
		const listing = await this.github.listProjects();
		return listing.map(({ projects, inaccessibleOwners }) => ({
			projects: projects
				.filter((p) => !p.closed)
				.toSorted((a, b) => a.ownerLogin.localeCompare(b.ownerLogin) || a.number - b.number),
			inaccessibleOwners: inaccessibleOwners.toSorted((a, b) => a.localeCompare(b))
		}));
	}
}

/**
 * Busca un Project por la URL que el usuario copia del navegador. Sirve cuando
 * la lista no lo trae: p. ej. un token de grano fino cuyo dueño es la
 * organización, que no aparece en las organizaciones del usuario.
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
	/** Mapeo propuesto por nombre de campo; la UI lo usa como valor inicial. */
	readonly suggested: ProjectFieldMapping | null;
}

/** Custom Fields de un Project para elegir el mapeo, con una propuesta por nombre. */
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
}

export type AddGitHubProjectError =
	| ValidationError
	| NotFoundError
	| ProjectAlreadyConfiguredError
	| GitHubError
	| StorageError;

/**
 * Empieza a seguir un Project v2. Vuelve a leer sus campos de GitHub para
 * comprobar que el mapeo apunta a campos que existen y son del tipo correcto,
 * y copia las opciones de Status como columnas del Kanban.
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
					timeFieldUnit: input.timeFieldUnit,
					at: this.clock.now()
				})
			);
		if (built.isErr()) return err(built.error);

		const saved = await this.configs.create(built.value);
		return saved.isErr() ? err(saved.error) : ok(built.value.clearEvents());
	}
}

/** Projects que Nexus sigue, sin llamar a GitHub. */
export class ListConfiguredProjects {
	constructor(private readonly configs: GitHubProjectConfigRepository) {}

	execute(): AsyncResult<readonly GitHubProjectConfig[], StorageError> {
		return this.configs.findAll();
	}
}

/** Deja de seguir un Project. Las tareas de sus issues se conservan, sin columna de Kanban. */
export class RemoveGitHubProject {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string): AsyncResult<void, ValidationError | NotFoundError | StorageError> {
		const id = ProjectConfigId.of(configId);
		if (id.isErr()) return err(id.error);
		const found = await this.configs.findById(id.value);
		if (found.isErr()) return err(found.error);
		if (found.value === null) return err(new NotFoundError('GitHubProjectConfig', configId));
		return this.configs.delete(found.value.remove(this.clock.now()));
	}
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
