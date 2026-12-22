import { combine, combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { NotFoundError, StorageError, ValidationError } from '#core/shared/errors';
import { Instant } from '#core/shared/time';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import type { RoundingMode, TimeFieldUnit } from '#core/domain/timetracking/time-sync-policy';
import { GitHubProjectConfig, priorityOptionsInOrder, type ProjectOwnerType } from '#core/domain/project/github-project-config';
import type { GitHubProjectConfigRepository } from '#core/domain/project/github-project-config-repository';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import type { DomainEventLog } from '../domain-event-log';
import { readRow } from '../row-reader';
import type { SqlDatabase, SqlRow, SqlValue } from '../sql-database';

const CONFIG_COLUMNS = `id, owner_login, owner_type, project_number, project_node_id, title,
	status_field_id, estimate_field_id, time_spent_field_id, time_field_unit,
	rounding_increment_min, rounding_mode, minimum_delta_min, push_while_running, post_summary_comment,
	only_assigned_to_me, last_pulled_at, created_at, updated_at, on_start_option_id, on_complete_option_id, on_reopen_option_id,
	priority_field_id, priority_options`;

/**
 * `GitHubProjectConfigRepository` over `github_project_configs` +
 * `project_status_options` (the columns, with their `position`). Deleting a
 * configuration takes its columns and repos with it (`ON DELETE CASCADE`) and
 * leaves its tasks without a Project (`ON DELETE SET NULL`).
 */
export class SqliteGitHubProjectConfigRepository implements GitHubProjectConfigRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly events: DomainEventLog
	) {}

	async create(config: GitHubProjectConfig): AsyncResult<void, StorageError> {
		const { project: p, fieldMapping: f, timeSync: t } = config;
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO github_project_configs (${CONFIG_COLUMNS})
				      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				params: [
					config.id.value,
					p.ownerLogin,
					p.ownerType,
					p.number,
					p.nodeId,
					p.title,
					f.statusFieldId,
					f.estimateFieldId,
					f.timeSpentFieldId,
					t.fieldUnit,
					t.roundingIncrementMinutes,
					t.roundingMode,
					t.minimumDeltaMinutes,
					t.pushWhileRunning ? 1 : 0,
					config.postSummaryComment ? 1 : 0,
					config.importFilter.onlyAssignedToMe ? 1 : 0,
					config.lastPulledAt?.epochMs ?? null,
					config.createdAt.epochMs,
					config.updatedAt.epochMs,
					config.workflow.onStartTimerOptionId,
					config.workflow.onCompleteOptionId,
					config.workflow.onReopenOptionId,
					config.priority.fieldId,
					priorityOptionsJson(config)
				]
			},
			...statusOptionRows(config),
			...this.events.statements(config.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	async update(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([
			{
				sql: `UPDATE github_project_configs SET only_assigned_to_me = ?, last_pulled_at = ?, updated_at = ?,
				        rounding_increment_min = ?, minimum_delta_min = ?, on_start_option_id = ?, on_complete_option_id = ?, on_reopen_option_id = ?,
				        priority_field_id = ?, priority_options = ?
				      WHERE id = ?`,
				params: [
					config.importFilter.onlyAssignedToMe ? 1 : 0,
					config.lastPulledAt?.epochMs ?? null,
					config.updatedAt.epochMs,
					config.timeSync.roundingIncrementMinutes,
					config.timeSync.minimumDeltaMinutes,
					config.workflow.onStartTimerOptionId,
					config.workflow.onCompleteOptionId,
					config.workflow.onReopenOptionId,
					config.priority.fieldId,
					priorityOptionsJson(config),
					config.id.value
				],
				expectChanges: 1
			},
			// Columns can change on every download (GitHub adds or renames options), so they are rewritten.
			{ sql: 'DELETE FROM project_status_options WHERE config_id = ?', params: [config.id.value] },
			...statusOptionRows(config),
			...this.events.statements(config.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('GitHubProjectConfig', config.id.value)));
	}

	async delete(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([
			{ sql: 'DELETE FROM github_project_configs WHERE id = ?', params: [config.id.value], expectChanges: 1 },
			...this.events.statements(config.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('GitHubProjectConfig', config.id.value)));
	}

	async findById(id: ProjectConfigId): AsyncResult<GitHubProjectConfig | null, StorageError> {
		return (await this.find('id = ?', [id.value])).map((list) => list[0] ?? null);
	}

	async findByProjectNodeId(nodeId: string): AsyncResult<GitHubProjectConfig | null, StorageError> {
		return (await this.find('project_node_id = ?', [nodeId])).map((list) => list[0] ?? null);
	}

	findAll(): AsyncResult<readonly GitHubProjectConfig[], StorageError> {
		return this.find('1 = 1', []);
	}

	private async find(where: string, params: readonly SqlValue[]): AsyncResult<readonly GitHubProjectConfig[], StorageError> {
		const configs = await this.db.select(
			`SELECT ${CONFIG_COLUMNS} FROM github_project_configs WHERE ${where} ORDER BY created_at, id`,
			params
		);
		if (configs.isErr()) return err(configs.error);
		if (configs.value.length === 0) return ok([]);

		const ids = configs.value.map((row) => row['id'] ?? null);
		const options = await this.db.select(
			`SELECT config_id, option_id, name, excluded_from_import FROM project_status_options
			 WHERE config_id IN (SELECT value FROM json_each(?)) ORDER BY config_id, position`,
			[JSON.stringify(ids)]
		);
		if (options.isErr()) return err(options.error);
		return combineAll(
			configs.value.map((row) => toConfig(row, options.value.filter((o) => o['config_id'] === row['id'])))
		);
	}
}

function toConfig(row: SqlRow, options: readonly SqlRow[]): Result<GitHubProjectConfig, StorageError> {
	return combine([
		readRow('github_project_configs', row, (r) => ({
			id: r.text('id'),
			ownerLogin: r.text('owner_login'),
			ownerType: r.text('owner_type'),
			number: r.int('project_number'),
			nodeId: r.text('project_node_id'),
			title: r.text('title'),
			statusFieldId: r.text('status_field_id'),
			estimateFieldId: r.textOrNull('estimate_field_id'),
			timeSpentFieldId: r.textOrNull('time_spent_field_id'),
			fieldUnit: r.text('time_field_unit'),
			roundingIncrement: r.int('rounding_increment_min'),
			roundingMode: r.text('rounding_mode'),
			minimumDelta: r.int('minimum_delta_min'),
			pushWhileRunning: r.int('push_while_running'),
			postSummaryComment: r.int('post_summary_comment'),
			onlyAssignedToMe: r.int('only_assigned_to_me'),
			lastPulledAt: r.intOrNull('last_pulled_at'),
			createdAt: r.int('created_at'),
			updatedAt: r.int('updated_at'),
			onStart: r.textOrNull('on_start_option_id'),
			onComplete: r.textOrNull('on_complete_option_id'),
			onReopen: r.textOrNull('on_reopen_option_id'),
			priorityFieldId: r.textOrNull('priority_field_id'),
			priorityOptions: r.text('priority_options')
		})),
		combineAll(
			options.map((o) => readRow('project_status_options', o, (r) => ({
				optionId: r.text('option_id'),
				name: r.text('name'),
				excluded: r.int('excluded_from_import') === 1
			})))
		)
	]).andThen(([raw, rawColumns]) =>
		combine([
			ProjectConfigId.of(raw.id),
			combineAll(rawColumns.map((c) => KanbanColumn.of(c.optionId, c.name))),
			raw.lastPulledAt === null ? ok<null, ValidationError>(null) : Instant.fromEpochMs(raw.lastPulledAt),
			Instant.fromEpochMs(raw.createdAt),
			Instant.fromEpochMs(raw.updatedAt),
			parsePriorityOptions(raw.priorityOptions)
		])
			.andThen(([id, columns, lastPulledAt, createdAt, updatedAt, priorityOptions]) =>
				GitHubProjectConfig.reconstitute({
					id,
					project: {
						nodeId: raw.nodeId,
						ownerLogin: raw.ownerLogin,
						// The schema's CHECK constraints guarantee these literals.
						ownerType: raw.ownerType as ProjectOwnerType,
						number: raw.number,
						title: raw.title
					},
					fieldMapping: {
						statusFieldId: raw.statusFieldId,
						estimateFieldId: raw.estimateFieldId,
						timeSpentFieldId: raw.timeSpentFieldId
					},
					columns,
					importFilter: {
						onlyAssignedToMe: raw.onlyAssignedToMe === 1,
						excludedColumnOptionIds: rawColumns.filter((c) => c.excluded).map((c) => c.optionId)
					},
					timeSync: {
						fieldUnit: raw.fieldUnit as TimeFieldUnit,
						roundingIncrementMinutes: raw.roundingIncrement,
						roundingMode: raw.roundingMode as RoundingMode,
						minimumDeltaMinutes: raw.minimumDelta,
						pushWhileRunning: raw.pushWhileRunning === 1
					},
					workflow: { onStartTimerOptionId: raw.onStart, onCompleteOptionId: raw.onComplete, onReopenOptionId: raw.onReopen },
					priority: { fieldId: raw.priorityFieldId, options: priorityOptionsInOrder(priorityOptions) },
					postSummaryComment: raw.postSummaryComment === 1,
					lastPulledAt,
					createdAt,
					updatedAt
				})
			)
			.mapErr((e) => new StorageError(`corrupt project config ${raw.id}: ${e.message}`))
	);
}

function statusOptionRows(config: GitHubProjectConfig) {
	return config.columns.map((column, position) => ({
		sql: `INSERT INTO project_status_options (config_id, option_id, name, color, position, excluded_from_import)
		      VALUES (?, ?, ?, NULL, ?, ?)`,
		params: [
			config.id.value,
			column.optionId,
			column.name,
			position,
			config.importFilter.excludedColumnOptionIds.includes(column.optionId) ? 1 : 0
		]
	}));
}

/** Priority options in order, as JSON `[{optionId, name}]` (the level comes from the order when read back). */
function priorityOptionsJson(config: GitHubProjectConfig): string {
	return JSON.stringify(config.priority.options.map((o) => ({ optionId: o.optionId, name: o.name })));
}

function parsePriorityOptions(json: string): Result<{ id: string; name: string }[], ValidationError> {
	const invalid = err(new ValidationError('priority_options', 'is not a JSON list of {optionId, name}'));
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		return invalid;
	}
	if (!Array.isArray(parsed)) return invalid;
	const options: { id: string; name: string }[] = [];
	for (const o of parsed as unknown[]) {
		const { optionId, name } = (o ?? {}) as Record<string, unknown>;
		if (typeof optionId !== 'string' || typeof name !== 'string') return invalid;
		options.push({ id: optionId, name });
	}
	return ok(options);
}
