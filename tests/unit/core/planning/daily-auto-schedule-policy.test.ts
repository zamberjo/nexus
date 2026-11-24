import { describe, expect, it } from 'vitest';
import { DailyAutoSchedulePolicy, type AutoScheduleConfig } from '#core/domain/planning/daily-auto-schedule-policy';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import { DailyPlan } from '#core/domain/planning/daily-plan';
import type { TaskSnapshot } from '#core/domain/task/task-snapshot';
import { DurationMinutes } from '#core/domain/timetracking/duration-minutes';
import { aTask, at, day, GITHUB_IN_PROJECT, taskId, unwrap, unwrapErr } from '../../../support/fixtures';

const TODAY = day('2026-11-23');
const T = at('2026-11-23T08:00:00Z');

const CONFIG: AutoScheduleConfig = {
	preferredColumns: ['In Progress', 'Todo'],
	excludedColumns: ['Done'],
	unestimatedFallback: null
};

let issue = 0;
/** Tarea de GitHub en una columna del Kanban (o local si `column` es null). */
function task(id: string, estimate: number | null, column: string | null, extra: Partial<TaskSnapshot> = {}) {
	issue += 1;
	return aTask({
		id,
		estimateMinutes: estimate,
		...(column === null
			? {}
			: {
					github: { ...GITHUB_IN_PROJECT, issueNumber: issue, issueNodeId: `I_${issue}`, projectItemId: `PVTI_${issue}` },
					kanbanColumn: { optionId: `opt-${column}`, name: column }
				}),
		...extra
	});
}

const plan = (hours: number) => DailyPlan.open({ date: TODAY, capacity: unwrap(DailyCapacity.ofHours(hours)), at: T });
const policy = (overrides: Partial<AutoScheduleConfig> = {}) => unwrap(DailyAutoSchedulePolicy.create({ ...CONFIG, ...overrides }));
const proposed = (p: { toSchedule: readonly { value: string }[] }) => p.toSchedule.map((id) => id.value);

describe('DailyAutoSchedulePolicy: orden de preferencia', () => {
	it('prioriza columna preferida, luego prioridad, luego fecha límite', () => {
		const tasks = [
			task('todo-low', 60, 'Todo', { priority: 'low' }),
			task('todo-high', 60, 'Todo', { priority: 'high' }),
			task('wip', 60, 'In Progress'),
			task('backlog', 60, 'Backlog'),
			task('local', 60, null),
			task('todo-high-due', 60, 'Todo', { priority: 'high', dueDate: '2026-11-25' })
		];
		const result = policy().propose({ plan: plan(8), today: TODAY, tasks, carriedOverIds: new Set() });
		expect(proposed(result)).toEqual(['wip', 'todo-high-due', 'todo-high', 'todo-low', 'backlog', 'local']);
	});

	it('las tareas vencidas o arrastradas de ayer van primero', () => {
		const tasks = [
			task('wip', 60, 'In Progress'),
			task('overdue', 60, 'Backlog', { dueDate: '2026-11-20' }),
			task('carried', 60, null)
		];
		const result = policy().propose({ plan: plan(8), today: TODAY, tasks, carriedOverIds: new Set(['carried']) });
		expect(proposed(result)).toEqual(['overdue', 'carried', 'wip']);
	});
});

describe('DailyAutoSchedulePolicy: presupuesto de tiempo', () => {
	it('llena de forma voraz: salta lo que no cabe y sigue con tareas más pequeñas', () => {
		const tasks = [task('big', 300, 'In Progress'), task('medium', 120, 'Todo'), task('small', 45, 'Todo')];
		const result = policy().propose({ plan: plan(3), today: TODAY, tasks, carriedOverIds: new Set() });
		expect(proposed(result)).toEqual(['small', 'medium']);
		expect(result.skipped.map((s) => [s.taskId.value, s.reason])).toEqual([['big', 'does_not_fit']]);
		expect(result.remainingAfter.minutes).toBe(15);
	});

	it('descuenta lo ya planificado y no repropone tareas ya en el plan', () => {
		const tasks = [task('already', 120, 'Todo'), task('a', 60, 'Todo'), task('b', 60, 'Todo')];
		const today = unwrap(plan(3).schedule(taskId('already'), T));
		const result = policy().propose({ plan: today, today: TODAY, tasks, carriedOverIds: new Set() });
		expect(proposed(result)).toEqual(['a']);
		expect(result.skipped.map((s) => s.taskId.value)).toEqual(['b']);
	});

	it('sin estimación: se salta, salvo que haya una estimación por defecto', () => {
		const tasks = [task('unknown', null, 'Todo')];
		const input = { plan: plan(2), today: TODAY, tasks, carriedOverIds: new Set<string>() };
		expect(policy().propose(input).skipped[0]?.reason).toBe('no_estimate');
		const withFallback = policy({ unestimatedFallback: unwrap(DurationMinutes.of(30)) }).propose(input);
		expect(proposed(withFallback)).toEqual(['unknown']);
		expect(withFallback.remainingAfter.minutes).toBe(90);
	});

	it('ignora tareas completadas y columnas excluidas', () => {
		const tasks = [task('done-col', 30, 'Done'), task('completed', 30, 'Todo', { completedAt: T.epochMs }), task('ok', 30, 'todo')];
		expect(proposed(policy().propose({ plan: plan(8), today: TODAY, tasks, carriedOverIds: new Set() }))).toEqual(['ok']);
	});

	it('rechaza una configuración contradictoria', () => {
		expect(unwrapErr(DailyAutoSchedulePolicy.create({ ...CONFIG, excludedColumns: ['todo'] })).kind).toBe('ValidationError');
	});
});
