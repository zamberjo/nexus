/** `0m`, `45m`, `2h`, `1h 30m` (mismo formato que `DurationMinutes.format`). */
export function formatMinutes(minutes: number): string {
	const total = Math.max(0, Math.round(minutes));
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) return `${m}m`;
	return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Cronómetro `h:mm:ss` a partir de milisegundos. */
export function formatClock(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;
	return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Valor para `<input type="datetime-local">` en la hora local del usuario. */
export function toLocalInput(epochMs: number): string {
	const d = new Date(epochMs);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Inverso de `toLocalInput`; `null` si el texto no es una fecha y hora válida. */
export function fromLocalInput(value: string): number | null {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
	const ms = new Date(value).getTime();
	return Number.isNaN(ms) ? null : ms;
}

/** Hora `hh:mm` local. */
export function formatTime(epochMs: number): string {
	return new Date(epochMs).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

/** Fecha civil `YYYY-MM-DD` desplazada `days` días. */
export function shiftDate(iso: string, days: number): string {
	const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
	const date = new Date(Date.UTC(y, m - 1, d + days));
	return date.toISOString().slice(0, 10);
}

/** «miércoles, 26 de noviembre» de una fecha civil. */
export function formatLongDate(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
