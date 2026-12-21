/**
 * Where a block logged only by its duration («1h 30m» on day X) lands: today
 * it ends now; on another day it starts where that day's last block ends, or
 * at 09:00 if there is none, so it doesn't overlap what is already logged.
 */
export interface QuickBlockInput {
	/** Local `YYYY-MM-DD`. */
	readonly date: string;
	readonly minutes: number;
	readonly nowEpochMs: number;
	/** The task's closed blocks (epoch ms). */
	readonly entries: readonly { readonly start: number; readonly end: number }[];
}

const DAY_START_HOUR = 9;

function localDay(epochMs: number): string {
	const d = new Date(epochMs);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function quickBlock({ date, minutes, nowEpochMs, entries }: QuickBlockInput): { start: number; end: number } | null {
	if (!Number.isInteger(minutes) || minutes <= 0) return null;
	const ms = minutes * 60_000;
	if (date === localDay(nowEpochMs)) return { start: nowEpochMs - ms, end: nowEpochMs };
	const [y, m, d] = date.split('-').map(Number) as [number, number, number];
	const dayStart = new Date(y, m - 1, d, 0, 0).getTime();
	const dayEnd = new Date(y, m - 1, d + 1, 0, 0).getTime();
	const lastEnd = entries.filter((e) => e.end > dayStart && e.end <= dayEnd).reduce((max, e) => Math.max(max, e.end), 0);
	const start = lastEnd > 0 ? lastEnd : new Date(y, m - 1, d, DAY_START_HOUR, 0).getTime();
	return { start, end: start + ms };
}
