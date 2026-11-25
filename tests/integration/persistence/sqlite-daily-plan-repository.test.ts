import { beforeEach, describe, expect, it } from 'vitest';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import { DailyPlan } from '#core/domain/planning/daily-plan';
import { DomainEventLog } from '#infrastructure/persistence/sqlite/domain-event-log';
import { SqliteDailyPlanRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-daily-plan-repository';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { at, day, SequentialIds, taskId, unwrap, unwrapErr } from '../../support/fixtures';

let db: NodeSqliteDatabase;
let repo: SqliteDailyPlanRepository;

const capacity = (hours: number) => unwrap(DailyCapacity.ofHours(hours));
const T0 = at('2026-11-03T07:00:00Z');

beforeEach(() => {
	db = NodeSqliteDatabase.inMemory();
	db.raw.exec(`INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('a', 'A', 0, 0), ('b', 'B', 0, 0), ('c', 'C', 0, 0)`);
	repo = new SqliteDailyPlanRepository(db, new DomainEventLog(new SequentialIds('evt'), 'device-1'));
});

describe('Repositorio de planes diarios', () => {
	it('un plan vuelve con su capacidad y sus tareas en orden', async () => {
		const plan = unwrap(DailyPlan.open({ date: day('2026-11-03'), capacity: capacity(6), at: T0 }).scheduleAll([taskId('b'), taskId('a')], T0));
		unwrap(await repo.create(plan));

		const loaded = unwrap(await repo.findByDate(day('2026-11-03')))!;
		expect(loaded.capacity.available.minutes).toBe(360);
		expect(loaded.taskIds.map((id) => id.value)).toEqual(['b', 'a']);
		expect(unwrap(await repo.findByDate(day('2026-11-04')))).toBeNull();
	});

	it('reordenar, quitar y añadir tareas se refleja tal cual y conserva cuándo entró cada una', async () => {
		const plan = unwrap(DailyPlan.open({ date: day('2026-11-03'), capacity: capacity(6), at: T0 }).scheduleAll([taskId('a'), taskId('b')], T0)).clearEvents();
		unwrap(await repo.create(plan));

		const later = at('2026-11-03T10:00:00Z');
		const changed = unwrap(
			unwrap(unwrap(plan.reorder(taskId('b'), 0, later)).unschedule(taskId('a'), later)).schedule(taskId('c'), later)
		).changeCapacity(capacity(4), later);
		unwrap(await repo.update(changed));

		const loaded = unwrap(await repo.findByDate(day('2026-11-03')))!;
		expect(loaded.taskIds.map((id) => id.value)).toEqual(['b', 'c']);
		expect(loaded.capacity.available.minutes).toBe(240);
		expect(db.raw.prepare('SELECT task_id, added_at FROM daily_plan_items ORDER BY position').all()).toEqual([
			{ task_id: 'b', added_at: T0.epochMs },
			{ task_id: 'c', added_at: later.epochMs }
		]);
	});

	it('el plan más reciente anterior a una fecha sirve para calcular lo arrastrado', async () => {
		for (const date of ['2026-10-30', '2026-11-02', '2026-11-05']) {
			unwrap(await repo.create(DailyPlan.open({ date: day(date), capacity: capacity(6), at: T0 })));
		}
		expect(unwrap(await repo.findLatestBefore(day('2026-11-03')))?.date.iso).toBe('2026-11-02');
		expect(unwrap(await repo.findLatestBefore(day('2026-10-30')))).toBeNull();
	});

	it('actualizar un plan que no existe es NotFoundError', async () => {
		const plan = DailyPlan.open({ date: day('2026-11-03'), capacity: capacity(6), at: T0 });
		expect(unwrapErr(await repo.update(plan)).kind).toBe('NotFoundError');
	});

	it('planificar una tarea que no existe falla entero por la clave foránea', async () => {
		const plan = unwrap(DailyPlan.open({ date: day('2026-11-03'), capacity: capacity(6), at: T0 }).schedule(taskId('ghost'), T0));
		expect(unwrapErr(await repo.create(plan)).kind).toBe('StorageError');
		expect(unwrap(await repo.findByDate(day('2026-11-03')))).toBeNull();
	});
});
