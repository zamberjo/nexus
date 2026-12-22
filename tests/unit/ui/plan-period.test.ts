import { describe, expect, it } from 'vitest';
import type { ProjectIteration } from '#core/application/ports/project-iterations';
import { sprintPeriodAt, stepPeriod, weekPeriod, weekRows } from '../../../src/ui/plan-period';

const sprint = (title: string, startDate: string, days = 14): ProjectIteration => ({ fieldName: 'Sprint', title, startDate, days });
/** With a gap of a week between the second and the third. */
const SPRINTS = [sprint('S1', '2026-11-30'), sprint('S2', '2026-12-14'), sprint('S3', '2027-01-04')];

describe('Period of the week screen', () => {
	it('a week goes from Monday to Sunday, also across years', () => {
		expect(weekPeriod('2026-12-22')).toEqual({ kind: 'week', from: '2026-12-21', to: '2026-12-27' });
		expect(weekPeriod('2026-12-21').from).toBe('2026-12-21');
		expect(weekPeriod('2027-01-03')).toEqual({ kind: 'week', from: '2026-12-28', to: '2027-01-03' });
	});

	it('the sprint is the one of that day; between two, the next; after all, the last', () => {
		const titleAt = (day: string) => {
			const period = sprintPeriodAt(SPRINTS, day);
			return period?.kind === 'sprint' ? period.sprint.title : null;
		};
		expect(['2026-12-13', '2026-12-14', '2026-12-27', '2026-12-30', '2027-06-01'].map(titleAt)).toEqual(['S1', 'S2', 'S2', 'S3', 'S3']);
		expect(sprintPeriodAt(SPRINTS, '2026-12-20')).toMatchObject({ from: '2026-12-14', to: '2026-12-27' });
		expect(sprintPeriodAt([], '2026-12-20')).toBeNull();
	});

	it('stepping moves by weeks or by sprints, and stops at the first and last sprint', () => {
		expect(stepPeriod(weekPeriod('2026-12-22'), -1, [])).toMatchObject({ from: '2026-12-14' });
		const second = sprintPeriodAt(SPRINTS, '2026-12-14')!;
		expect(stepPeriod(second, 1, SPRINTS)).toMatchObject({ from: '2027-01-04' });
		expect(stepPeriod(sprintPeriodAt(SPRINTS, '2026-11-30')!, -1, SPRINTS)).toBeNull();
		expect(stepPeriod(sprintPeriodAt(SPRINTS, '2027-01-04')!, 1, SPRINTS)).toBeNull();
	});

	it('a sprint starting midweek leaves empty the days before it in its first row', () => {
		const days = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map((iso) => ({ date: { iso } }));
		const iso = weekRows(days).map((row) => row.map((d) => d?.date.iso.slice(8) ?? null));
		expect(iso).toEqual([
			[null, null, '16', '17', '18', '19', '20'],
			['21', null, null, null, null, null, null]
		]);
	});
});
