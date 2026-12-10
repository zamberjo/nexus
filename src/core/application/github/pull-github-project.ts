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
import type { ProjectItemOrderStore } from '../ports/project-item-order';
import type { GitHubConnectionStore } from '../ports/github-connection-store';
import type { TimeSyncStateStore } from '../ports/time-sync-state';
import type { RemoteFields, RemoteFieldsStore } from '../ports/remote-fields';
import type { TaskId } from '../../domain/task/task-id';
import { TimeSyncPolicy } from '../../domain/timetracking/time-sync-policy';
import type { GitHubError, GitHubPort, GitHubProjectItem } from '../ports/github';
import { loadConfig } from './github-projects';

export interface PullSummary {
	/** Issues nuevas convertidas en tareas. */
	readonly created: number;
	/** Tareas existentes que han cambiado (título, columna, estimación, abierta/cerrada). */
	readonly updated: number;
	/** Tareas quitadas: su item ya no pasa el filtro o ya no está en el Project. */
	readonly removed: number;
	/** Issues que el filtro de importación deja fuera (o cerradas sin tarea). */
	readonly skipped: number;
	readonly pulledAt: Instant;
}

export type PullError = ValidationError | NotFoundError | StorageError | GitHubError;

/**
 * Descarga las issues de un Project v2 y deja las tareas igual que el
 * Project visto a través de su filtro de importación.
 *
 * - Item que pasa el filtro: su tarea se crea, se actualiza o se restaura
 *   si se había quitado. En título, columna, estimación (si está mapeada) y
 *   abierta/cerrada manda GitHub; subir los cambios locales es cosa del Outbox.
 *   Una issue cerrada sin tarea no se crea.
 * - Item que ya no pasa el filtro (p. ej. movido a una columna excluida o
 *   reasignado) o que ha salido del Project: su tarea se quita. Es un
 *   tombstone: el tiempo imputado se conserva y vuelve si la tarea vuelve.
 *   Una tarea con el cronómetro en marcha no se quita: se actualiza.
 * - Un item que no se puede leer (datos raros de GitHub) se salta: no
 *   bloquea al resto.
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
		private readonly itemOrder: ProjectItemOrderStore
	) {}

	async execute(configId: string): AsyncResult<PullSummary, PullError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const account = await this.account.load();
		if (account.isErr()) return err(account.error);
		if (account.value === null) return err(new GitHubNotConnectedError());

		const refreshed = await this.refreshColumns(config.value);
		if (refreshed.isErr()) return err(refreshed.error);

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		// Lo local de este Project, leído de una vez: un Project grande tiene cientos de items
		// que no son tuyos, y consultar la base por cada uno (un viaje a Rust) era lo que más tardaba.
		const imported = await this.tasks.findMatching(new ByProjectConfigSpec(config.value.id.value));
		if (imported.isErr()) return err(imported.error);
		const ids = imported.value.map((t) => t.id);
		const references = await this.remoteFields.load(ids);
		if (references.isErr()) return err(references.error);
		const timeStates = await this.timeSync.load(ids);
		if (timeStates.isErr()) return err(timeStates.error);
		const context: PullContext = {
			config: refreshed.value,
			viewerLogin: account.value.login,
			runningTaskId: running.value?.taskId.value ?? null,
			byIssue: new Map(imported.value.flatMap((t) => (t.github === null ? [] : [[issueKey(t.github.issue.repository.slug, t.github.issue.number.value), t] as const]))),
			references: references.value,
			withTimeState: new Set(timeStates.value.keys())
		};

		// El detalle (labels, PRs, checks) solo se pide de lo que se importa o se actualiza: el resto
		// del Project solo hace falta para saber qué sigue en él y qué ha dejado de pasar el filtro.
		const items = await this.github.projectItems(config.value.project.nodeId, (item) => {
			const local = context.byIssue.get(issueKey(item.issue.repository, item.issue.number)) ?? null;
			const known = local !== null;
			// La del cronómetro en marcha no se quita aunque deje de pasar el filtro: se sigue actualizando.
			if (local !== null && local.id.value === context.runningTaskId) return true;
			const admitted = context.config.admitsForImport(
				{ assignees: item.issue.assignees, statusOptionId: item.singleSelectValues[context.config.fieldMapping.statusFieldId] ?? null },
				context.viewerLogin
			);
			return admitted && (known || !item.issue.closed);
		});
		if (items.isErr()) return err(items.error);
		if (items.value === null) return err(new NotFoundError('GitHubProject', config.value.project.nodeId));

		// Orden de las tarjetas en GitHub (la lista viene por posición): solo se escribe si cambia.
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

		// Tareas del Project cuyo item ya no está en él.
		for (const task of imported.value) {
			const issue = task.github?.issue;
			if (issue === undefined || seenIssues.has(issueKey(issue.repository.slug, issue.number.value))) continue;
			if (task.id.value === context.runningTaskId) continue;
			const removed = await this.tasks.remove(task.remove('left the project', this.clock.now()));
			if (removed.isErr()) return err(removed.error);
			counts.removed++;
		}

		const { created, updated, removed, skipped } = counts;
		const pulledAt = this.clock.now();
		const saved = await this.configs.update(refreshed.value.markPulled(pulledAt, { created, updated, removed }));
		if (saved.isErr()) return err(saved.error);
		return ok({ created, updated, removed, skipped, pulledAt });
	}

	/**
	 * Las columnas se guardaron al configurar el Project. Si después alguien
	 * añade, renombra o quita opciones del campo Status, se ponen las de ahora:
	 * si no, una issue movida a una opción nueva no cambiaría de columna aquí.
	 */
	private async refreshColumns(config: GitHubProjectConfig): AsyncResult<GitHubProjectConfig, PullError> {
		const fields = await this.github.projectFields(config.project.nodeId);
		if (fields.isErr()) return err(fields.error);
		const status = fields.value?.singleSelectFields.find((f) => f.id === config.fieldMapping.statusFieldId);
		if (status === undefined || status.options.length === 0) return ok(config);
		const columns = combineAll(status.options.map((o) => KanbanColumn.of(o.id, o.name)));
		if (columns.isErr()) return ok(config);
		const refreshed = config.refreshColumns(columns.value, this.clock.now()).unwrapOr(config);
		// Las opciones de prioridad también pueden cambiar en GitHub; si el campo desaparece, se deja de usar.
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
		const admitted = config.admitsForImport({ assignees: item.issue.assignees, statusOptionId }, viewerLogin);

		// La de este Project ya está leída; si no, solo se busca cuando se importaría (la mayoría no).
		const known = context.byIssue.get(issueKey(item.issue.repository, item.issue.number)) ?? null;
		const existing = known !== null || !admitted ? ok<Task | null, StorageError>(known) : await this.tasks.findByIssue(link.issue);
		if (existing.isErr()) return err(existing.error);

		// Sin detalle, lo único que se puede decidir es quitarla (ya no pasa el filtro); actualizarla
		// con labels y PRs vacíos los borraría.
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
				// Una tarea que vuelve toma lo que diga GitHub: lo local es de antes de quitarla.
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
			// Si el usuario la ha cambiado mientras tanto (p. ej. la acaba de completar), no se pisa:
			// la siguiente sincronización la reconcilia con lo que haya entonces.
			const saved = await this.tasks.updateIfUnchanged(next, existing.value.updatedAt);
			if (saved.isErr()) return err(saved.error);
			if (!saved.value) return ok('skipped');
		}
		return this.afterSave(context, item, remote.value, next.id, next === existing.value ? 'unchanged' : 'updated');
	}

	/**
	 * Tras guardar la tarea: la columna y estimación de GitHub pasan a ser la
	 * referencia de la reconciliación, y se anota la base de tiempo si falta.
	 */
	private async afterSave(context: PullContext, item: GitHubProjectItem, remote: RemoteIssue, taskId: TaskId, outcome: Outcome): AsyncResult<Outcome, StorageError> {
		const next: RemoteFields = {
			statusOptionId: remote.statusOptionId,
			estimateMinutes: remote.estimate?.minutes ?? null,
			issueClosed: item.issue.closed,
			priorityOptionId: remote.priorityOptionId
		};
		const previous = context.references.get(taskId.value);
		// Solo se escribe si cambia: en una sincronización sin cambios no hay escrituras.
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
		if (context.withTimeState.has(taskId.value)) return ok(outcome);
		return this.withBaseline(context.config, item, taskId, outcome);
	}

	/**
	 * La primera vez que Nexus ve la tarea en un Project con campo de tiempo,
	 * anota lo que ese campo ya tenía en GitHub como base. Las siguientes
	 * veces no hace nada: después, el campo lo escribe Nexus.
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
	readonly config: GitHubProjectConfig;
	readonly viewerLogin: string;
	/** Tarea con el cronómetro en marcha: nunca se quita en una descarga. */
	readonly runningTaskId: string | null;
	/** Tareas de este Project, por issue (`issueKey`). */
	readonly byIssue: ReadonlyMap<string, Task>;
	/** Referencias de la reconciliación de esas tareas. */
	readonly references: ReadonlyMap<string, RemoteFields>;
	/** Tareas que ya tienen estado de tiempo (su base ya está anotada). */
	readonly withTimeState: ReadonlySet<string>;
}

/** Clave de una issue sin distinguir mayúsculas en el repositorio, como hace GitHub. */
function issueKey(repository: string, number: number): string {
	return `${repository.toLowerCase()}#${number}`;
}

interface RemoteIssue {
	readonly link: GitHubLink;
	readonly title: TaskTitle;
	readonly statusOptionId: string | null;
	/** Opción del campo de prioridad; `null` si no tiene o el Project no usa prioridad. */
	readonly priorityOptionId: string | null;
	/** `false`: el Project no mapea estimación y la local no se toca. */
	readonly estimateMapped: boolean;
	readonly estimate: DurationMinutes | null;
	/** PRs que cerrarán la issue; los que no se pueden validar se descartan. */
	readonly pullRequests: readonly LinkedPullRequest[];
	/** Labels, asignados y comentarios; si GitHub da algo raro, se queda sin ellos. */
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
			// Columna, prioridad y estimación tienen su sitio; el resto se enseña tal cual.
			fields: item.fieldValues
				.filter((f) => f.fieldId !== statusFieldId && f.fieldId !== estimateFieldId && f.fieldId !== config.priority.fieldId)
				.map(({ name, value }) => ({ name, value }))
		}).unwrapOr(IssueDetails.NONE),
		estimateMapped: estimateFieldId !== null,
		estimate: estimateFieldId === null ? null : toMinutes(item.numberValues[estimateFieldId], config.timeSync.fieldUnit)
	});
}

/** Valor del campo numérico en minutos; vacío o no válido (negativo) es "sin estimar". */
function toMinutes(value: number | undefined, unit: 'hours' | 'minutes'): DurationMinutes | null {
	if (value === undefined) return null;
	const minutes = DurationMinutes.of(Math.round(unit === 'hours' ? value * 60 : value));
	return minutes.isOk() ? minutes.value : null;
}

/**
 * Aplica a la tarea lo que dice GitHub. Devuelve la misma instancia si no cambia nada.
 *
 * Columna y estimación se reconcilian en tres vías con `reference`, lo último
 * en lo que GitHub y Nexus coincidían. Si GitHub ha cambiado respecto a la
 * referencia (o no hay referencia), gana GitHub. Si no ha cambiado, se
 * conserva el valor local: puede ser un cambio hecho en Nexus pendiente de subir.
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
	// La columna local sigue existiendo pero GitHub la ha renombrado.
	const renamed = next.kanbanColumn === null ? null : config.columnFor(next.kanbanColumn.optionId);
	if (renamed !== null && renamed.name !== next.kanbanColumn?.name) next = next.moveToColumn(renamed, at).unwrapOr(next);
	if (remote.estimateMapped && estimateChangedInGitHub) next = next.estimateAs(remote.estimate, at);
	// Prioridad del campo del Project (P0, P1…): también en tres vías.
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
	// Completada en Nexus con la issue abierta: es lo normal (completar no cierra la issue). Solo se reabre
	// si en GitHub se ha reabierto la issue o se ha movido de columna desde la última vez que coincidían.
	const reopenedInGitHub = reference !== null && (reference.issueClosed === true || reference.statusOptionId !== remote.statusOptionId);
	if (!closed && next.isCompleted && reopenedInGitHub) next = next.reopen(at).unwrapOr(next);
	return next;
}
