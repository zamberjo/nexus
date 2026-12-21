import { describe, expect, it } from 'vitest';
import { DailyCapacity } from '#core/domain/planning/daily-capacity';
import { DailyPlan } from '#core/domain/planning/daily-plan';
import { aTask, at, day, taskId, unwrap, unwrapErr } from '../../../support/fixtures';

const T = at('2026-11-23T08:00:00Z');
const sixHours = unwrap(DailyCapacity.ofHours(6));
const emptyPlan = () => DailyPlan.open({ date: day('2026-11-23'), capacity: sixHours, at: T });
const ids = (plan: DailyPlan) => plan.taskIds.map((id) => id.value);

describe('DailyCapacity', () => {
	it('accepts 0 to 24 h', () => {
		expect(sixHours.available.minutes).toBe(360);
		expect(unwrapErr(DailyCapacity.ofHours(25)).field).toBe('dailyCapacity');
		expect(unwrapErr(DailyCapacity.of(-1)).field).toBe('dailyCapacity');
	});
});

describe('DailyPlan: what I do today and in what order', () => {
	it('appends tasks at the end and rejects duplicates', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b')], T));
		expect(ids(plan)).toEqual(['a', 'b']);
		expect(unwrapErr(plan.schedule(taskId('a'), T)).kind).toBe('TaskAlreadyPlannedError');
		expect(plan.domainEvents.map((e) => e.type)).toEqual(['DailyPlanOpened', 'TaskScheduledForDay', 'TaskScheduledForDay']);
	});

	it('removes and reorders (clamping the index to the valid range)', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b'), taskId('c')], T));
		expect(ids(unwrap(plan.reorder(taskId('c'), 0, T)))).toEqual(['c', 'a', 'b']);
		expect(ids(unwrap(plan.reorder(taskId('a'), 99, T)))).toEqual(['b', 'c', 'a']);
		expect(unwrap(plan.reorder(taskId('b'), 1, T))).toBe(plan); // same position: no change
		expect(ids(unwrap(plan.unschedule(taskId('b'), T)))).toEqual(['a', 'c']);
		expect(unwrapErr(plan.unschedule(taskId('z'), T)).kind).toBe('TaskNotPlannedError');
	});

	it('reconstitute rejects plans with duplicate tasks', () => {
		expect(
			unwrapErr(
				DailyPlan.reconstitute({ date: day('2026-11-23'), capacity: sixHours, taskIds: [taskId('a'), taskId('a')], createdAt: T, updatedAt: T })
			).field
		).toBe('dailyPlan.taskIds');
	});
});

describe('DailyPlan.usage: capacity bar', () => {
	const tasks = [
		aTask({ id: 'a', estimateMinutes: 240 }),
		aTask({ id: 'b', estimateMinutes: 180 }),
		aTask({ id: 'c', estimateMinutes: null }),
		aTask({ id: 'not-planned', estimateMinutes: 600 })
	];

	it('adds up only planned estimates and flags overload', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b'), taskId('c')], T));
		const usage = plan.usage(tasks);
		expect(usage.planned.minutes).toBe(420);
		expect(usage.remaining.minutes).toBe(0);
		expect(usage.overload.minutes).toBe(60);
		expect(usage.isOverloaded).toBe(true);
		expect(usage.unestimatedCount).toBe(1);
	});

	it('without overload, reports the remaining time', () => {
		const usage = unwrap(emptyPlan().schedule(taskId('b'), T)).usage(tasks);
		expect(usage.remaining.minutes).toBe(180);
		expect(usage.isOverloaded).toBe(false);
	});

	it('unfinishedTaskIds returns what carries over to the next day', () => {
		const plan = unwrap(emptyPlan().scheduleAll([taskId('a'), taskId('b')], T));
		const done = aTask({ id: 'a', completedAt: T.epochMs });
		expect(plan.unfinishedTaskIds([done, aTask({ id: 'b' })]).map((id) => id.value)).toEqual(['b']);
	});
});
