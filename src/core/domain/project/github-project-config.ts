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

/**
 * Qué items del Project se convierten en tareas de Nexus al descargar. Solo
 * decide las altas: una tarea que ya existe se sigue actualizando aunque su
 * item deje de pasar el filtro (por ejemplo, al moverse a Done).
 */
export interface ProjectImportFilter {
	/** Solo issues asignadas al dueño del token, como `assignee:@me` en GitHub. */
	readonly onlyAssignedToMe: boolean;
	/** Opciones de Status cuyos items no se importan (Backlog, Done...). */
	readonly excludedColumnOptionIds: readonly string[];
}

/**
 * Flujo de trabajo del Project: a qué columna (opción de Status) pasa una
 * tarea en cada paso. `null`: ese paso no la mueve.
 */
export interface ProjectWorkflow {
	/** Al iniciar su cronómetro, si está en una columna anterior a esta. */
	readonly onStartTimerOptionId: string | null;
	/** Al completarla en Nexus. */
	readonly onCompleteOptionId: string | null;
}

/** Una opción del campo de prioridad del Project, con su nivel en Nexus. */
export interface PriorityOption {
	readonly optionId: string;
	/** Como se llama en GitHub (P0, P1…): es lo que enseña la app. */
	readonly name: string;
	readonly level: PriorityLevel;
}

/** Campo de prioridad del Project. `fieldId: null`: no tiene (la prioridad es solo local). */
export interface ProjectPriority {
	readonly fieldId: string | null;
	/** En el orden de GitHub: la primera es la más prioritaria. */
	readonly options: readonly PriorityOption[];
}

/**
 * Nivel de cada opción según su orden: la primera (P0) es urgente, la segunda
 * alta, la tercera media y el resto baja. Así P0/P1/P2, Critical/High/Low o
 * Alta/Media/Baja se entienden igual.
 */
export function priorityOptionsInOrder(options: readonly { readonly id: string; readonly name: string }[]): PriorityOption[] {
	const levels: PriorityLevel[] = ['urgent', 'high', 'medium'];
	return options.map((o, i) => ({ optionId: o.id, name: o.name, level: levels[i] ?? 'low' }));
}

/** Lo que el filtro necesita saber de un item del Project. */
export interface ImportCandidate {
	readonly assignees: readonly string[];
	readonly statusOptionId: string | null;
}

export interface GitHubProjectConfigProps {
	readonly id: ProjectConfigId;
	readonly project: GitHubProjectRef;
	readonly fieldMapping: ProjectFieldMapping;
	/** Opciones del campo Status, en el orden de GitHub. */
	readonly columns: readonly KanbanColumn[];
	readonly importFilter: ProjectImportFilter;
	readonly timeSync: TimeSyncPolicyConfig;
	readonly workflow: ProjectWorkflow;
	readonly priority: ProjectPriority;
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
	readonly importFilter: ProjectImportFilter;
	readonly timeFieldUnit: TimeFieldUnit;
	/** Campo de prioridad y sus opciones; `null`: sin prioridad. */
	readonly priority?: { readonly fieldId: string; readonly options: readonly { readonly id: string; readonly name: string }[] } | null;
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
			importFilter: input.importFilter,
			timeSync: { ...TimeSyncPolicy.DEFAULT_CONFIG, fieldUnit: input.timeFieldUnit },
			workflow: { onStartTimerOptionId: inProgressColumn(input.columns), onCompleteOptionId: null },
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

	/** Nivel de una opción del campo de prioridad; `null` si no es de él (o no hay campo). */
	priorityLevelOf(optionId: string | null): PriorityLevel | null {
		return optionId === null ? null : (this.priority.options.find((o) => o.optionId === optionId)?.level ?? null);
	}

	/** Opción que representa un nivel en GitHub (la primera con ese nivel); `null` para «sin prioridad» o si no hay. */
	priorityOptionFor(level: PriorityLevel): string | null {
		return this.priority.options.find((o) => o.level === level)?.optionId ?? null;
	}

	/**
	 * Elige (o quita, con `null`) el campo de prioridad y pone sus opciones de
	 * ahora. También lo usa la descarga para refrescar las opciones.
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

	/** Posición de una columna en el tablero; `-1` si no es de este Project. */
	columnIndex(optionId: string | null): number {
		return optionId === null ? -1 : this.columns.findIndex((c) => c.optionId === optionId);
	}

	/**
	 * Cambia el flujo de trabajo y cómo se sube el tiempo (redondeo y cambio
	 * mínimo). Las columnas del flujo tienen que ser del Project.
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
							roundingIncrementMinutes: timeSync.roundingIncrementMinutes,
							minimumDeltaMinutes: timeSync.minimumDeltaMinutes
						}
					}
				])
		);
	}

	/** Columna de Kanban de una opción de Status; `null` si GitHub tiene una opción que aquí no está. */
	columnFor(optionId: string | null): KanbanColumn | null {
		return optionId === null ? null : (this.columns.find((c) => c.optionId === optionId) ?? null);
	}

	/** ¿Se convierte este item en una tarea nueva? `viewerLogin` es el dueño del token. */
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
	 * Pone las columnas que tiene ahora el campo Status en GitHub: opciones
	 * nuevas, renombradas, quitadas o reordenadas. Las columnas excluidas de la
	 * importación que ya no existen salen del filtro.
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
		const workflow = { onStartTimerOptionId: keep(this.workflow.onStartTimerOptionId), onCompleteOptionId: keep(this.workflow.onCompleteOptionId) };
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

	/** Anota una descarga completa desde GitHub. */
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
	const excluded = props.importFilter.excludedColumnOptionIds;
	if (excluded.some((id) => !optionIds.includes(id))) return invalid('importFilter.excludedColumnOptionIds', 'contains an option that is not a column');
	if (new Set(excluded).size !== excluded.length) return invalid('importFilter.excludedColumnOptionIds', 'contains duplicates');
	if (props.priority.fieldId !== null) {
		if (props.priority.fieldId === fieldMapping.statusFieldId) return invalid('priority.fieldId', 'cannot be the Status field');
		if (props.priority.options.length === 0) return invalid('priority.options', 'the priority field needs at least one option');
	}
	for (const [field, id] of [
		['workflow.onStartTimerOptionId', props.workflow.onStartTimerOptionId],
		['workflow.onCompleteOptionId', props.workflow.onCompleteOptionId]
	] as const) {
		if (id !== null && !optionIds.includes(id)) return invalid(field, 'is not a column of this project');
	}
	return TimeSyncPolicy.create(props.timeSync).map(() => props);
}

function invalid(field: string, message: string): Result<never, ValidationError> {
	return err(new ValidationError(field, message));
}

/** Columna «en curso» de un tablero recién configurado (In Progress, Doing, En curso…), si la hay. */
function inProgressColumn(columns: readonly KanbanColumn[]): string | null {
	return columns.find((c) => /in progress|doing|en curso|en progreso|wip/i.test(c.name))?.optionId ?? null;
}
