import { err, ok, type AsyncResult, type Result } from '../../shared/result';
import { GitHubNotConnectedError, NotFoundError, type StorageError, type ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { Instant } from '../../shared/time';
import type { GitHubProjectConfig } from '../../domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import { GitHubIssueId, GitHubLink } from '../../domain/task/github-refs';
import type { Task } from '../../domain/task/task';
import type { TaskFactory } from '../../domain/task/task-factory';
import type { TaskRepository } from '../../domain/task/task-repository';
import { TaskTitle } from '../../domain/task/task-title';
import { DurationMinutes } from '../../domain/timetracking/duration-minutes';
import type { GitHubConnectionStore } from '../ports/github-connection-store';
import type { GitHubError, GitHubPort, GitHubProjectItem } from '../ports/github';
import { loadConfig } from './github-projects';

export interface PullSummary {
	/** Issues nuevas convertidas en tareas. */
	readonly created: number;
	/** Tareas existentes que han cambiado (título, columna, estimación, abierta/cerrada). */
	readonly updated: number;
	/** Issues que el filtro de importación deja fuera (o cerradas sin tarea). */
	readonly skipped: number;
	readonly pulledAt: Instant;
}

export type PullError = ValidationError | NotFoundError | StorageError | GitHubError;

/**
 * Descarga las issues de un Project v2 y las refleja en las tareas.
 *
 * - Una issue que ya tiene tarea se actualiza siempre: título, columna,
 *   estimación (si está mapeada) y abierta/cerrada. En esos campos manda
 *   GitHub; subir los cambios locales es cosa del Outbox.
 * - Una issue sin tarea se crea solo si está abierta y pasa el filtro de
 *   importación del Project (asignada a mí, columna no excluida).
 * - Un item que no se puede leer (datos raros de GitHub) se salta: no
 *   bloquea al resto.
 */
export class PullGitHubProject {
	constructor(
		private readonly github: GitHubPort,
		private readonly configs: GitHubProjectConfigRepository,
		private readonly tasks: TaskRepository,
		private readonly factory: TaskFactory,
		private readonly account: GitHubConnectionStore,
		private readonly clock: ClockPort
	) {}

	async execute(configId: string): AsyncResult<PullSummary, PullError> {
		const config = await loadConfig(this.configs, configId);
		if (config.isErr()) return err(config.error);
		const account = await this.account.load();
		if (account.isErr()) return err(account.error);
		if (account.value === null) return err(new GitHubNotConnectedError());

		const items = await this.github.projectItems(config.value.project.nodeId);
		if (items.isErr()) return err(items.error);
		if (items.value === null) return err(new NotFoundError('GitHubProject', config.value.project.nodeId));

		let created = 0;
		let updated = 0;
		let skipped = 0;
		for (const item of items.value) {
			const outcome = await this.pullItem(config.value, item, account.value.login);
			if (outcome.isErr()) return err(outcome.error);
			if (outcome.value === 'created') created++;
			else if (outcome.value === 'updated') updated++;
			else if (outcome.value === 'skipped') skipped++;
		}

		const pulledAt = this.clock.now();
		const saved = await this.configs.update(config.value.markPulled(pulledAt, { created, updated }));
		if (saved.isErr()) return err(saved.error);
		return ok({ created, updated, skipped, pulledAt });
	}

	private async pullItem(
		config: GitHubProjectConfig,
		item: GitHubProjectItem,
		viewerLogin: string
	): AsyncResult<'created' | 'updated' | 'unchanged' | 'skipped', StorageError | NotFoundError> {
		const remote = readItem(config, item);
		if (remote.isErr()) return ok('skipped');
		const { link, title, statusOptionId } = remote.value;

		const existing = await this.tasks.findByIssue(link.issue);
		if (existing.isErr()) return err(existing.error);

		if (existing.value === null) {
			if (item.issue.closed || !config.admitsForImport({ assignees: item.issue.assignees, statusOptionId }, viewerLogin)) {
				return ok('skipped');
			}
			const task = this.factory.createFromIssue({
				link,
				title: title.value,
				column: config.columnFor(statusOptionId),
				estimate: remote.value.estimate,
				closed: false
			});
			if (task.isErr()) return ok('skipped');
			const saved = await this.tasks.create(task.value);
			return saved.isErr() ? err(saved.error) : ok('created');
		}

		const next = applyRemote(existing.value, remote.value, config, item.issue.closed, this.clock.now());
		if (next === existing.value) return ok('unchanged');
		const saved = await this.tasks.update(next);
		return saved.isErr() ? err(saved.error) : ok('updated');
	}
}

interface RemoteIssue {
	readonly link: GitHubLink;
	readonly title: TaskTitle;
	readonly statusOptionId: string | null;
	/** `false`: el Project no mapea estimación y la local no se toca. */
	readonly estimateMapped: boolean;
	readonly estimate: DurationMinutes | null;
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

/** Aplica a la tarea lo que dice GitHub. Devuelve la misma instancia si no cambia nada. */
function applyRemote(task: Task, remote: RemoteIssue, config: GitHubProjectConfig, closed: boolean, at: Instant): Task {
	let next = task.relink(remote.link, at).unwrapOr(task);
	next = next.rename(remote.title, at);
	const column = config.columnFor(remote.statusOptionId);
	if (column !== null) next = next.moveToColumn(column, at).unwrapOr(next);
	if (remote.estimateMapped) next = next.estimateAs(remote.estimate, at);
	if (closed && !next.isCompleted) next = next.complete(at).unwrapOr(next);
	if (!closed && next.isCompleted) next = next.reopen(at).unwrapOr(next);
	return next;
}
