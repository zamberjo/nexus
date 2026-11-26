import type { ClockPort } from '#core/shared/clock';
import { Instant, LocalDate } from '#core/shared/time';

/** Reloj del sistema. "Hoy" es la fecha civil en la zona horaria local del usuario. */
export class SystemClock implements ClockPort {
	now(): Instant {
		const now = Instant.fromEpochMs(Date.now());
		// Date.now() siempre es un entero positivo: este Err no puede darse.
		if (now.isErr()) throw new Error(now.error.message);
		return now.value;
	}

	dayBounds(date: LocalDate): { start: Instant; end: Instant } {
		const [y, m, d] = date.iso.split('-').map(Number) as [number, number, number];
		// Medianoche local; con cambio de hora el día dura 23 o 25 h.
		const at = (day: number) => {
			const instant = Instant.fromEpochMs(new Date(y, m - 1, day).getTime());
			if (instant.isErr()) throw new Error(instant.error.message);
			return instant.value;
		};
		return { start: at(d), end: at(d + 1) };
	}

	today(): LocalDate {
		const d = new Date();
		const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
		const date = LocalDate.parse(iso);
		if (date.isErr()) throw new Error(date.error.message);
		return date.value;
	}
}

const pad = (n: number) => String(n).padStart(2, '0');
