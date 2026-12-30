import { locale, t } from './i18n';

/** `0m`, `45m`, `2h`, `1h 30m` (same format as `DurationMinutes.format`). */
export function formatMinutes(minutes: number): string {
	const total = Math.max(0, Math.round(minutes));
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) return `${m}m`;
	return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Timer `h:mm:ss` from milliseconds. */
export function formatClock(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;
	return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Local civil date `YYYY-MM-DD` of an instant. */
export function toLocalDate(epochMs: number): string {
	const d = new Date(epochMs);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local time `hh:mm` of an instant, for a block's time fields. */
export function toClockInput(epochMs: number): string {
	const d = new Date(epochMs);
	return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Typed time: `9`, `09`, `930`, `0930`, `9:30`, `9.30` or `9h30`.
 * Returns minutes since midnight, or `null` if it is not a valid time.
 */
export function parseClock(text: string): number | null {
	const t = text.trim().toLowerCase();
	const match = /^(\d{1,2})$/.exec(t) ?? /^(\d{1,2})[:.h](\d{2})?$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t);
	if (match === null) return null;
	const h = Number(match[1]);
	const m = match[2] === undefined ? 0 : Number(match[2]);
	return h > 23 || m > 59 ? null : h * 60 + m;
}

/**
 * Start and end (epoch ms) of a block on `date` (`YYYY-MM-DD`, local time).
 * `null` if either time is invalid. An end before the start is not fixed here
 * (it does not cross midnight): the domain rejects it.
 */
export function blockRange(date: string, start: string, end: string): { start: number; end: number } | null {
	const from = parseClock(start);
	const to = parseClock(end);
	const [y, m, d] = date.split('-').map(Number) as [number, number, number];
	if (from === null || to === null || !y || !m || !d) return null;
	const at = (minutes: number, dayOffset: number) => new Date(y, m - 1, d + dayOffset, Math.floor(minutes / 60), minutes % 60).getTime();
	return { start: at(from, 0), end: at(to, 0) };
}

/** Local time `hh:mm`. */
export function formatTime(epochMs: number): string {
	return new Date(epochMs).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export const formatMinuteOfDay = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Civil date `YYYY-MM-DD` shifted by `days` days. */
export function shiftDate(iso: string, days: number): string {
	const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
	const date = new Date(Date.UTC(y, m - 1, d + days));
	return date.toISOString().slice(0, 10);
}

/** «26 nov 2026» from a civil date. */
export const formatDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** «miércoles, 26 de noviembre» from a civil date. */
export function formatLongDate(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/**
 * Typed duration, in minutes: `90`, `90m`, `2h`, `1h30`, `1h 30m`, `1,5h` or
 * `1.5h`. `null` if it cannot be parsed or is 0.
 */
export function parseDuration(text: string): number | null {
	const t = text.trim().toLowerCase().replace(',', '.');
	let m: RegExpExecArray | null;
	let minutes: number | null = null;
	if ((m = /^(\d+)\s*(?:m|min)?$/.exec(t))) minutes = Number(m[1]);
	else if ((m = /^(\d+(?:\.\d+)?)\s*h$/.exec(t))) minutes = Math.round(Number(m[1]) * 60);
	else if ((m = /^(\d+)\s*h\s*(\d{1,2})\s*(?:m|min)?$/.exec(t))) minutes = Number(m[1]) * 60 + Number(m[2]);
	return minutes === null || minutes <= 0 ? null : minutes;
}

/** Under a minute: `age` says «ahora», which doesn't go after «hace». */
export const isJustNow = (atEpochMs: number, nowEpochMs: number) => nowEpochMs - atEpochMs < 60_000;

/** Short age: «ahora», «14 min», «2 h», «5 d». */
export function age(atEpochMs: number, nowEpochMs: number): string {
	if (isJustNow(atEpochMs, nowEpochMs)) return t('shell.age.now');
	const minutes = Math.floor((nowEpochMs - atEpochMs) / 60_000);
	if (minutes < 60) return t('shell.age.minutes', { count: minutes });
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return t('shell.age.hours', { count: hours });
	return t('shell.age.days', { count: Math.floor(hours / 24) });
}
