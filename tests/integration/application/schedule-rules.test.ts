import { describe, expect, it } from 'vitest';
import { GetScheduleRules, UpdateScheduleRules } from '#core/application/planning/schedule-rules';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

describe('Rules of the plan proposal', () => {
	const setup = () => {
		const app = testApp();
		return { get: new GetScheduleRules(app.settings), update: new UpdateScheduleRules(app.settings) };
	};

	it('are remembered', async () => {
		const { get, update } = setup();
		unwrap(await update.execute({ preferredColumns: ['Review'], excludedColumns: [], unestimatedFallbackMinutes: 45 }));
		const rules = unwrap(await get.execute());
		expect([rules.preferredColumns, rules.excludedColumns, rules.unestimatedFallback?.minutes]).toEqual([['Review'], [], 45]);
		unwrap(await update.execute({ preferredColumns: ['Review'], excludedColumns: [], unestimatedFallbackMinutes: null }));
		expect(unwrap(await get.execute()).unestimatedFallback).toBeNull();
	});

	it('a column cannot be first and never at once, nor the duration negative; nothing is stored then', async () => {
		const { get, update } = setup();
		const before = unwrap(await get.execute());
		expect(unwrapErr(await update.execute({ preferredColumns: ['Todo'], excludedColumns: ['todo'], unestimatedFallbackMinutes: null })).kind).toBe('ValidationError');
		expect(unwrapErr(await update.execute({ preferredColumns: [], excludedColumns: [], unestimatedFallbackMinutes: -1 })).kind).toBe('ValidationError');
		expect(unwrap(await get.execute())).toEqual(before);
	});
});
