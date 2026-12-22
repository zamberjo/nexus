import type { ProjectIteration } from '#core/application/ports/project-iterations';
import { shiftDate } from './format';

/** What the week screen shows: a calendar week, or a sprint of the followed Projects. */
export type PlanPeriod =
	| { readonly kind: 'week'; readonly from: string; readonly to: string }
	| { readonly kind: 'sprint'; readonly from: string; readonly to: string; readonly sprint: ProjectIteration };

/** Day of the week with Monday as 0. */
export function weekdayOf(iso: string): number {
	return (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export const mondayOf = (iso: string) => shiftDate(iso, -weekdayOf(iso));

export function weekPeriod(day: string): PlanPeriod {
	const from = mondayOf(day);
	return { kind: 'week', from, to: shiftDate(from, 6) };
}

const lastDay = (sprint: ProjectIteration) => shiftDate(sprint.startDate, sprint.days - 1);

function sprintPeriod(sprint: ProjectIteration): PlanPeriod {
	return { kind: 'sprint', from: sprint.startDate, to: lastDay(sprint), sprint };
}

/** The sprint that contains `day`; between sprints, the next one; after all of them, the last. `null` without sprints. */
export function sprintPeriodAt(sprints: readonly ProjectIteration[], day: string): PlanPeriod | null {
	const sprint = sprints.find((s) => day <= lastDay(s)) ?? sprints.at(-1);
	return sprint === undefined ? null : sprintPeriod(sprint);
}

/** The period before (-1) or after (+1); `null` if there is no other sprint on that side. */
export function stepPeriod(period: PlanPeriod, offset: -1 | 1, sprints: readonly ProjectIteration[]): PlanPeriod | null {
	if (period.kind === 'week') return weekPeriod(shiftDate(period.from, offset * 7));
	const index = sprints.findIndex((s) => s.startDate === period.sprint.startDate && s.title === period.sprint.title);
	const sprint = index === -1 ? undefined : sprints[index + offset];
	return sprint === undefined ? null : sprintPeriod(sprint);
}

/** Splits days into Monday-to-Sunday rows; `null` fills the days outside the period. */
export function weekRows<T extends { readonly date: { readonly iso: string } }>(days: readonly T[]): (T | null)[][] {
	const rows: (T | null)[][] = [];
	for (const day of days) {
		const column = weekdayOf(day.date.iso);
		if (rows.length === 0 || column === 0) rows.push(Array.from({ length: 7 }, () => null));
		rows.at(-1)![column] = day;
	}
	return rows;
}
