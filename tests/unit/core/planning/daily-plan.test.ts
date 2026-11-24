import { describe, expect, it } from 'vitest';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import { DailyPlan } from '#core/domain/planning/daily-plan';
import { aTask, at, day, taskId, unwrap, unwrapErr } from '../../../support/fixtures';

const T = at('2026-11-23T08:00:00Z');
const sixHours = unwrap(DailyCapacity.ofHours(6));
const emptyPlan = () => DailyPlan.open({ date: day('2026-11-23'), capacity: sixHours, at: T });
const ids = (plan: DailyPlan) => plan.taskIds.map((id) => id.value);

describe('DailyCapacity', () => {
	it('acepta de 0 a 24 h', () => {
		expect(sixHours.available.minutes).toBe(360);
		expect(unwrapErr(DailyCapacity.ofHours(25)).field).toBe('dailyCapacity');
		expect(unwrapErr(DailyCapacity.of(-1)).field).toBe('dailyCapacity');
	});
});

describe('DailyPlan: qué hago hoy y en qué orden', () => {
	it('añade tareas al final y no permite duplicados', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b')], T));
		expect(ids(plan)).toEqual(['a', 'b']);
		expect(unwrapErr(plan.schedule(taskId('a'), T)).kind).toBe('TaskAlreadyPlannedError');
		expect(plan.domainEvents.map((e) => e.type)).toEqual(['DailyPlanOpened', 'TaskScheduledForDay', 'TaskScheduledForDay']);
	});

	it('quita y reordena (acotando el índice al rango válido)', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b'), taskId('c')], T));
		expect(ids(unwrap(plan.reorder(taskId('c'), 0, T)))).toEqual(['c', 'a', 'b']);
		expect(ids(unwrap(plan.reorder(taskId('a'), 99, T)))).toEqual(['b', 'c', 'a']);
		expect(unwrap(plan.reorder(taskId('b'), 1, T))).toBe(plan); // misma posición: sin cambio
		expect(ids(unwrap(plan.unschedule(taskId('b'), T)))).toEqual(['a', 'c']);
		expect(unwrapErr(plan.unschedule(taskId('z'), T)).kind).toBe('TaskNotPlannedError');
	});

	it('reconstitute rechaza planes con tareas duplicadas', () => {
		expect(
			unwrapErr(
				DailyPlan.reconstitute({ date: day('2026-11-23'), capacity: sixHours, taskIds: [taskId('a'), taskId('a')], createdAt: T, updatedAt: T })
			).field
		).toBe('dailyPlan.taskIds');
	});
});

describe('DailyPlan.usage: barra de capacidad', () => {
	const tasks = [
		aTask({ id: 'a', estimateMinutes: 240 }),
		aTask({ id: 'b', estimateMinutes: 180 }),
		aTask({ id: 'c', estimateMinutes: null }),
		aTask({ id: 'not-planned', estimateMinutes: 600 })
	];

	it('suma solo las estimaciones planificadas y avisa de la sobrecarga', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b'), taskId('c')], T));
		const usage = plan.usage(tasks);
		expect(usage.planned.minutes).toBe(420);
		expect(usage.remaining.minutes).toBe(0);
		expect(usage.overload.minutes).toBe(60);
		expect(usage.isOverloaded).toBe(true);
		expect(usage.unestimatedCount).toBe(1);
	});

	it('sin sobrecarga, informa del tiempo restante', () => {
		const usage = unwrap(emptyPlan().schedule(taskId('b'), T)).usage(tasks);
		expect(usage.remaining.minutes).toBe(180);
		expect(usage.isOverloaded).toBe(false);
	});

	it('unfinishedTaskIds devuelve lo que se arrastra al día siguiente', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b')], T));
		const done = aTask({ id: 'a', completedAt: T.epochMs });
		expect(plan.unfinishedTaskIds([done, aTask({ id: 'b' })]).map((id) => id.value)).toEqual(['b']);
	});
});
