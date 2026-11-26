import type { Instant, LocalDate } from './time';

/**
 * Puerto de reloj. El dominio nunca lee `Date.now()` directamente: así los
 * tests son deterministas y la zona horaria del usuario la resuelve el adaptador.
 */
export interface ClockPort {
	now(): Instant;
	/** Fecha civil actual en la zona horaria del usuario. */
	today(): LocalDate;
	/** Primer instante del día civil `date` y primero del siguiente, en la zona horaria del usuario. */
	dayBounds(date: LocalDate): { readonly start: Instant; readonly end: Instant };
}
