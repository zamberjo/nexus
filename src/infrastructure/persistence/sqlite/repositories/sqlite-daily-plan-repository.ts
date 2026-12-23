import { combine, combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { NotFoundError, StorageError } from '#core/shared/errors';
import { Instant, LocalDate } from '#core/shared/time';
import { TaskId } from '#core/domain/task/task-id';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import { DailyPlan } from '#core/domain/planning/daily-plan';
import type { DailyPlanRepository } from '#core/domain/planning/daily-plan-repository';
import type { DomainEventLog } from '../domain-event-log';
import { readRow } from '../row-reader';
import type { SqlDatabase, SqlRow, SqlStatement, SqlValue } from '../sql-database';

/**
 * `DailyPlanRepository` over `daily_plans` + `daily_plan_items`. Plan order is
 * the `position` column; `added_at` keeps when each task was added even after
 * reordering.
 */
export class SqliteDailyPlanRepository implements DailyPlanRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly events: DomainEventLog
	) {}

	async create(plan: DailyPlan): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: 'INSERT INTO daily_plans (plan_date, capacity_minutes, created_at, updated_at) VALUES (?, ?, ?, ?)',
				params: [plan.date.iso, plan.capacity.available.minutes, plan.createdAt.epochMs, plan.updatedAt.epochMs]
			},
			...itemStatements(plan),
			...this.events.statements(plan.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	async update(plan: DailyPlan): AsyncResult<void, StorageError | NotFoundError> {
		const ids = plan.taskIds.map((id) => id.value);
		const result = await this.db.transaction([
			{
				sql: `UPDATE daily_plans SET capacity_minutes = ?, updated_at = ?, version = version + 1 WHERE plan_date = ?`,
				params: [plan.capacity.available.minutes, plan.updatedAt.epochMs, plan.date.iso],
				expectChanges: 1
			},
			{
				sql: `DELETE FROM daily_plan_items WHERE plan_date = ? AND task_id NOT IN (SELECT value FROM json_each(?))`,
				params: [plan.date.iso, JSON.stringify(ids)]
			},
			...itemStatements(plan),
			...this.events.statements(plan.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('DailyPlan', plan.date.iso)));
	}

	async findByDate(date: LocalDate): AsyncResult<DailyPlan | null, StorageError> {
		return this.findOne('plan_date = ?', [date.iso]);
	}

	async findBetween(from: LocalDate, to: LocalDate): AsyncResult<readonly DailyPlan[], StorageError> {
		const range = [from.iso, to.iso];
		const plans = await this.db.select('SELECT plan_date, capacity_minutes, created_at, updated_at FROM daily_plans WHERE plan_date BETWEEN ? AND ? ORDER BY plan_date', range);
		if (plans.isErr()) return err(plans.error);
		const items = await this.db.select('SELECT plan_date, task_id FROM daily_plan_items WHERE plan_date BETWEEN ? AND ? ORDER BY plan_date, position', range);
		if (items.isErr()) return err(items.error);
		return combineAll(plans.value.map((row) => toDailyPlan(row, items.value.filter((item) => item['plan_date'] === row['plan_date']))));
	}

	async findLatestBefore(date: LocalDate): AsyncResult<DailyPlan | null, StorageError> {
		return this.findOne('plan_date < ? ORDER BY plan_date DESC LIMIT 1', [date.iso]);
	}

	private async findOne(whereAndOrder: string, params: readonly SqlValue[]): AsyncResult<DailyPlan | null, StorageError> {
		const plans = await this.db.select(
			`SELECT plan_date, capacity_minutes, created_at, updated_at FROM daily_plans WHERE ${whereAndOrder}`,
			params
		);
		if (plans.isErr()) return err(plans.error);
		const row = plans.value[0];
		if (row === undefined) return ok(null);

		const items = await this.db.select('SELECT task_id FROM daily_plan_items WHERE plan_date = ? ORDER BY position', [
			row['plan_date'] ?? null
		]);
		if (items.isErr()) return err(items.error);
		return toDailyPlan(row, items.value);
	}
}

/** UPSERT of each item with its position: items already there keep their `added_at`. */
function itemStatements(plan: DailyPlan): SqlStatement[] {
	return plan.taskIds.map((id, position) => ({
		sql: `INSERT INTO daily_plan_items (plan_date, task_id, position, added_at) VALUES (?, ?, ?, ?)
		      ON CONFLICT (plan_date, task_id) DO UPDATE SET position = excluded.position`,
		params: [plan.date.iso, id.value, position, plan.updatedAt.epochMs]
	}));
}

function toDailyPlan(row: SqlRow, items: readonly SqlRow[]): Result<DailyPlan, StorageError> {
	return combine([
		readRow('daily_plans', row, (r) => ({
			date: r.text('plan_date'),
			capacity: r.int('capacity_minutes'),
			createdAt: r.int('created_at'),
			updatedAt: r.int('updated_at')
		})),
		combineAll(items.map((item) => readRow('daily_plan_items', item, (r) => r.text('task_id'))))
	]).andThen(([raw, taskIds]) =>
		combine([
			LocalDate.parse(raw.date),
			DailyCapacity.of(raw.capacity),
			combineAll(taskIds.map(TaskId.of)),
			Instant.fromEpochMs(raw.createdAt),
			Instant.fromEpochMs(raw.updatedAt)
		])
			.andThen(([date, capacity, ids, createdAt, updatedAt]) =>
				DailyPlan.reconstitute({ date, capacity, taskIds: ids, createdAt, updatedAt })
			)
			.mapErr((e) => new StorageError(`corrupt daily plan ${raw.date}: ${e.message}`))
	);
}
