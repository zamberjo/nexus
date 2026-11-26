import { err, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { Entity } from '../../shared/entity';
import type { Instant } from '../../shared/time';
import type { KanbanColumn } from '../task/kanban-column';
import { TimeSyncPolicy, type TimeFieldUnit, type TimeSyncPolicyConfig } from '../timetracking/time-sync-policy';
import { PROJECT_CONFIG_AGGREGATE, type GitHubProjectConfigEvent } from './events';
import type { ProjectConfigId } from './project-config-id';

export type ProjectOwnerType = 'organization' | 'user';

/** Qué Project v2 de GitHub es: los datos que identifican y muestran el tablero. */
export interface GitHubProjectRef {
	readonly nodeId: string;
	readonly ownerLogin: string;
	readonly ownerType: ProjectOwnerType;
	readonly number: number;
	readonly title: string;
}

/**
 * Qué Custom Field del Project representa cada concepto de Nexus. `Status` es
 * obligatorio porque sus opciones son las columnas del Kanban; estimación y
 * tiempo imputado son opcionales (`null`: no se sincronizan).
 */
export interface ProjectFieldMapping {
	readonly statusFieldId: string;
	readonly estimateFieldId: string | null;
	readonly timeSpentFieldId: string | null;
}

export interface GitHubProjectConfigProps {
	readonly id: ProjectConfigId;
	readonly project: GitHubProjectRef;
	readonly fieldMapping: ProjectFieldMapping;
	/** Opciones del campo Status, en el orden de GitHub. */
	readonly columns: readonly KanbanColumn[];
	readonly timeSync: TimeSyncPolicyConfig;
	readonly postSummaryComment: boolean;
	/** Última descarga completa desde GitHub; `null`: nunca sincronizado. */
	readonly lastPulledAt: Instant | null;
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

export interface ConfigureProjectInput {
	readonly id: ProjectConfigId;
	readonly project: GitHubProjectRef;
	readonly fieldMapping: ProjectFieldMapping;
	readonly columns: readonly KanbanColumn[];
	readonly timeFieldUnit: TimeFieldUnit;
	readonly at: Instant;
}

/**
 * Un Project v2 de GitHub que Nexus sigue: qué tablero es, cómo se leen sus
 * Custom Fields y cómo se sube el tiempo imputado. Las tareas de sus issues
 * lo referencian por `id`.
 */
export class GitHubProjectConfig extends Entity<ProjectConfigId> {
	private constructor(
		private readonly props: GitHubProjectConfigProps,
		readonly domainEvents: readonly GitHubProjectConfigEvent[]
	) {
		super();
	}

	/** Alta de un Project con la política de tiempo por defecto (solo cambia la unidad del campo). */
	static configure(input: ConfigureProjectInput): Result<GitHubProjectConfig, ValidationError> {
		const props: GitHubProjectConfigProps = {
			id: input.id,
			project: input.project,
			fieldMapping: input.fieldMapping,
			columns: input.columns,
			timeSync: { ...TimeSyncPolicy.DEFAULT_CONFIG, fieldUnit: input.timeFieldUnit },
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
							columnOptionIds: valid.columns.map((c) => c.optionId)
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
	get timeSync(): TimeSyncPolicyConfig {
		return this.props.timeSync;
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

	/** Deja de seguir el Project. La instancia devuelta lleva el evento para el repositorio. */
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
	return TimeSyncPolicy.create(props.timeSync).map(() => props);
}

function invalid(field: string, message: string): Result<never, ValidationError> {
	return err(new ValidationError(field, message));
}
