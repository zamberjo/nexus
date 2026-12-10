import { combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { NotFoundError, StorageError } from '#core/shared/errors';
import type { Specification } from '#core/shared/specification';
import type { Instant } from '#core/shared/time';
import type { GitHubIssueId } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import type { TaskFactory } from '#core/domain/task/task-factory';
import type { TaskId } from '#core/domain/task/task-id';
import type { TaskRepository } from '#core/domain/task/task-repository';
import { toTaskSnapshot, type LinkedPullRequestSnapshot, type TaskSnapshot } from '#core/domain/task/task-snapshot';
import type { DomainEventLog } from '../domain-event-log';
import { readRow } from '../row-reader';
import type { SqlDatabase, SqlRow, SqlStatement, SqlValue } from '../sql-database';
import { translateTaskSpec } from '../task-spec-sql';

const TASK_COLUMNS = `tasks.id, tasks.title, tasks.priority, tasks.estimate_minutes, tasks.due_date, tasks.completed_at,
	tasks.gh_repo_owner, tasks.gh_repo_name, tasks.gh_issue_number, tasks.gh_issue_node_id, tasks.gh_project_item_id, tasks.gh_project_config_id,
	tasks.kanban_option_id, tasks.kanban_column_name, tasks.gh_labels, tasks.gh_assignees, tasks.gh_comment_count, tasks.gh_fields,
	tasks.created_at, tasks.updated_at`;

/** Límite holgado por debajo de los 32 766 parámetros que admite SQLite. */
const IN_CHUNK = 500;

/**
 * `TaskRepository` sobre SQLite. Una tarea ocupa una fila de `tasks` más sus
 * filas en `linked_pull_requests`; ambas se escriben en el mismo lote que los
 * eventos de dominio. Las tareas con `deleted_at` (tombstones) no existen
 * para el dominio.
 */
export class SqliteTaskRepository implements TaskRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly factory: TaskFactory,
		private readonly events: DomainEventLog
	) {}

	async create(task: Task): AsyncResult<void, StorageError> {
		const s = toTaskSnapshot(task);
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO tasks (id, title, priority, estimate_minutes, due_date, completed_at,
				        gh_repo_owner, gh_repo_name, gh_issue_number, gh_issue_node_id, gh_project_item_id,
				        gh_project_config_id, kanban_option_id, kanban_column_name, gh_labels, gh_assignees, gh_comment_count,
				        gh_fields, created_at, updated_at)
				      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				params: [s.id, ...mutableColumns(s), s.createdAt, s.updatedAt]
			},
			...pullRequestInserts(s),
			...this.events.statements(task.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	update(task: Task): AsyncResult<void, StorageError | NotFoundError> {
		return this.write(task, 'update');
	}

	async updateIfUnchanged(task: Task, readAt: Instant): AsyncResult<boolean, StorageError> {
		const written = await this.write(task, 'update', readAt);
		if (written.isOk()) return ok(true);
		return written.error.kind === 'NotFoundError' ? ok(false) : err(written.error);
	}

	restore(task: Task): AsyncResult<void, StorageError | NotFoundError> {
		return this.write(task, 'restore');
	}

	async remove(task: Task): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([
			{
				sql: 'UPDATE tasks SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND deleted_at IS NULL',
				params: [task.updatedAt.epochMs, task.updatedAt.epochMs, task.id.value],
				expectChanges: 1
			},
			...this.events.statements(task.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('Task', task.id.value)));
	}

	/** `update` escribe sobre una tarea viva; `restore`, sobre un tombstone, que deja de serlo. */
	private async write(task: Task, mode: 'update' | 'restore', readAt: Instant | null = null): AsyncResult<void, StorageError | NotFoundError> {
		const s = toTaskSnapshot(task);
		const result = await this.db.transaction([
			{
				sql: `UPDATE tasks SET title = ?, priority = ?, estimate_minutes = ?, due_date = ?, completed_at = ?,
				        gh_repo_owner = ?, gh_repo_name = ?, gh_issue_number = ?, gh_issue_node_id = ?, gh_project_item_id = ?,
				        gh_project_config_id = ?, kanban_option_id = ?, kanban_column_name = ?, gh_labels = ?, gh_assignees = ?,
				        gh_comment_count = ?, gh_fields = ?, updated_at = ?, version = version + 1,
				        deleted_at = NULL
				      WHERE id = ? AND deleted_at IS ${mode === 'update' ? 'NULL' : 'NOT NULL'}${readAt === null ? '' : ' AND updated_at = ?'}`,
				params: [...mutableColumns(s), s.updatedAt, s.id, ...(readAt === null ? [] : [readAt.epochMs])],
				expectChanges: 1
			},
			{ sql: 'DELETE FROM linked_pull_requests WHERE task_id = ?', params: [s.id] },
			...pullRequestInserts(s),
			...this.events.statements(task.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('Task', s.id)));
	}

	async findById(id: TaskId): AsyncResult<Task | null, StorageError> {
		const tasks = await this.query('tasks.id = ?', [id.value]);
		return tasks.map((found) => found[0] ?? null);
	}

	async findByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError> {
		const tasks = await this.query(ISSUE_WHERE, issueParams(issue));
		return tasks.map((found) => found[0] ?? null);
	}

	async findRemovedByIssue(issue: GitHubIssueId): AsyncResult<Task | null, StorageError> {
		const tasks = await this.query(ISSUE_WHERE, issueParams(issue), 'removed');
		return tasks.map((found) => found[0] ?? null);
	}

	async findMatching(spec: Specification<Task>): AsyncResult<readonly Task[], StorageError> {
		const filter = translateTaskSpec(spec);
		const tasks = await this.query(filter.sql, filter.params);
		return filter.exact ? tasks : tasks.map((found) => spec.filter(found));
	}

	/** Lee las tareas que cumplen `where`, ordenadas por antigüedad, con sus PRs. */
	private async query(
		where: string,
		params: readonly SqlValue[],
		state: 'live' | 'removed' = 'live'
	): AsyncResult<readonly Task[], StorageError> {
		const tombstone = state === 'live' ? 'tasks.deleted_at IS NULL' : 'tasks.deleted_at IS NOT NULL';
		const rows = await this.db.select(
			`SELECT ${TASK_COLUMNS} FROM tasks WHERE ${tombstone} AND (${where}) ORDER BY tasks.created_at, tasks.id`,
			params
		);
		if (rows.isErr()) return err(rows.error);
		const prs = await this.pullRequestsOf(rows.value.map((r) => String(r['id'])));
		if (prs.isErr()) return err(prs.error);
		return combineAll(rows.value.map((row) => this.toTask(row, prs.value.get(String(row['id'])) ?? [])));
	}

	private async pullRequestsOf(taskIds: readonly string[]): AsyncResult<Map<string, LinkedPullRequestSnapshot[]>, StorageError> {
		const byTask = new Map<string, LinkedPullRequestSnapshot[]>();
		for (let i = 0; i < taskIds.length; i += IN_CHUNK) {
			const chunk = taskIds.slice(i, i + IN_CHUNK);
			const rows = await this.db.select(
				`SELECT task_id, repo_owner, repo_name, pr_number, node_id, title, url, state, remote_updated_at,
				        branch, checks_state, checks_passed, checks_total
				 FROM linked_pull_requests WHERE task_id IN (${chunk.map(() => '?').join(', ')})
				 ORDER BY repo_owner, repo_name, pr_number`,
				chunk
			);
			if (rows.isErr()) return err(rows.error);
			for (const row of rows.value) {
				const pr = readRow('linked_pull_requests', row, (r) => ({
					taskId: r.text('task_id'),
					snapshot: {
						repository: `${r.text('repo_owner')}/${r.text('repo_name')}`,
						number: r.int('pr_number'),
						nodeId: r.text('node_id'),
						title: r.text('title'),
						url: r.text('url'),
						state: r.text('state'),
						remoteUpdatedAt: r.int('remote_updated_at'),
						branch: r.textOrNull('branch'),
						checks: readChecks(r.textOrNull('checks_state'), r.intOrNull('checks_passed'), r.intOrNull('checks_total'))
					}
				}));
				if (pr.isErr()) return err(pr.error);
				byTask.set(pr.value.taskId, [...(byTask.get(pr.value.taskId) ?? []), pr.value.snapshot]);
			}
		}
		return ok(byTask);
	}

	private toTask(row: SqlRow, linkedPullRequests: readonly LinkedPullRequestSnapshot[]): Result<Task, StorageError> {
		return readRow('tasks', row, (r): TaskSnapshot => {
			const owner = r.textOrNull('gh_repo_owner');
			const optionId = r.textOrNull('kanban_option_id');
			return {
				id: r.text('id'),
				title: r.text('title'),
				github:
					owner === null
						? null
						: {
								repository: `${owner}/${r.text('gh_repo_name')}`,
								issueNumber: r.int('gh_issue_number'),
								issueNodeId: r.text('gh_issue_node_id'),
								projectItemId: r.textOrNull('gh_project_item_id'),
								projectConfigId: r.textOrNull('gh_project_config_id')
							},
				kanbanColumn: optionId === null ? null : { optionId, name: r.text('kanban_column_name') },
				priority: r.text('priority'),
				estimateMinutes: r.intOrNull('estimate_minutes'),
				dueDate: r.textOrNull('due_date'),
				linkedPullRequests,
				details: {
					labels: parseJsonArray(r.text('gh_labels')) as { name: string; color: string }[],
					assignees: parseJsonArray(r.text('gh_assignees')) as string[],
					commentCount: r.int('gh_comment_count'),
					fields: parseJsonArray(r.text('gh_fields')) as { name: string; value: string }[]
				},
				completedAt: r.intOrNull('completed_at'),
				createdAt: r.int('created_at'),
				updatedAt: r.int('updated_at')
			};
		}).andThen((snapshot) =>
			this.factory
				.reconstitute(snapshot)
				.mapErr((e) => new StorageError(`corrupt task ${snapshot.id}: ${e.message}`))
		);
	}
}

function readChecks(state: string | null, passed: number | null, total: number | null): LinkedPullRequestSnapshot['checks'] {
	return state === null || passed === null || total === null ? null : { state, passed, total };
}

/** JSON de una columna con lista; si no es una lista, vacía (el CHECK del esquema ya exige JSON válido). */
function parseJsonArray(text: string): unknown[] {
	const value: unknown = JSON.parse(text);
	return Array.isArray(value) ? value : [];
}

const ISSUE_WHERE = 'tasks.gh_repo_owner = ? COLLATE NOCASE AND tasks.gh_repo_name = ? COLLATE NOCASE AND tasks.gh_issue_number = ?';

function issueParams(issue: GitHubIssueId): SqlValue[] {
	return [issue.repository.owner, issue.repository.name, issue.number.value];
}

/** Columnas que cambian con las transiciones, en el orden de los INSERT/UPDATE. */
function mutableColumns(s: TaskSnapshot): SqlValue[] {
	const [owner, name] = s.github === null ? [null, null] : splitSlug(s.github.repository);
	return [
		s.title,
		s.priority,
		s.estimateMinutes,
		s.dueDate,
		s.completedAt,
		owner,
		name,
		s.github?.issueNumber ?? null,
		s.github?.issueNodeId ?? null,
		s.github?.projectItemId ?? null,
		s.github?.projectConfigId ?? null,
		s.kanbanColumn?.optionId ?? null,
		s.kanbanColumn?.name ?? null,
		JSON.stringify(s.details.labels),
		JSON.stringify(s.details.assignees),
		s.details.commentCount,
		JSON.stringify(s.details.fields)
	];
}

function pullRequestInserts(s: TaskSnapshot): SqlStatement[] {
	return s.linkedPullRequests.map((pr) => {
		const [owner, name] = splitSlug(pr.repository);
		return {
			sql: `INSERT INTO linked_pull_requests (task_id, repo_owner, repo_name, pr_number, node_id, title, url, state, remote_updated_at,
			        branch, checks_state, checks_passed, checks_total)
			      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			params: [
				s.id,
				owner,
				name,
				pr.number,
				pr.nodeId,
				pr.title,
				pr.url,
				pr.state,
				pr.remoteUpdatedAt,
				pr.branch,
				pr.checks?.state ?? null,
				pr.checks?.passed ?? null,
				pr.checks?.total ?? null
			]
		};
	});
}

/** El snapshot ya viene validado por `RepositoryRef`: siempre es `owner/name`. */
function splitSlug(slug: string): [string, string] {
	const slash = slug.indexOf('/');
	return [slug.slice(0, slash), slug.slice(slash + 1)];
}
