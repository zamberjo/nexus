import { describe, expect, it } from 'vitest';
import { formatClock, formatMinutes, fromLocalInput, shiftDate, toLocalInput } from '../../../src/ui/format';
import { actionFor, shortcutOf } from '../../../src/ui/shortcuts';

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}, target: unknown = null) => ({
	key: k,
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	shiftKey: false,
	target: target as EventTarget | null,
	...mods
});

describe('Formato de tiempos', () => {
	it.each([
		[0, '0m'],
		[45, '45m'],
		[120, '2h'],
		[90, '1h 30m']
	])('%i minutos se muestran como %s', (minutes, text) => {
		expect(formatMinutes(minutes)).toBe(text);
	});

	it('el cronómetro muestra horas, minutos y segundos', () => {
		expect(formatClock(3_723_000)).toBe('1:02:03');
		expect(formatClock(-5)).toBe('0:00:00');
	});

	it('datetime-local ida y vuelta en hora local, y texto inválido es null', () => {
		const ms = new Date(2026, 10, 26, 9, 5).getTime();
		expect(toLocalInput(ms)).toBe('2026-11-26T09:05');
		expect(fromLocalInput('2026-11-26T09:05')).toBe(ms);
		expect(fromLocalInput('ayer')).toBeNull();
	});

	it('desplaza fechas civiles cruzando meses y años', () => {
		expect(shiftDate('2026-11-30', 1)).toBe('2026-12-01');
		expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
	});
});

describe('Atajos de teclado', () => {
	const bindings = { 'ctrl+k': 'palette', j: 'down', 'alt+arrowup': 'up' };

	it('normaliza modificadores; Cmd cuenta como Ctrl', () => {
		expect(shortcutOf(key('K', { ctrlKey: true }))).toBe('ctrl+k');
		expect(shortcutOf(key('k', { metaKey: true }))).toBe('ctrl+k');
		expect(shortcutOf(key('ArrowUp', { altKey: true }))).toBe('alt+arrowup');
	});

	it('las teclas sueltas no son atajos mientras se escribe en un campo', () => {
		expect(actionFor(bindings, key('j'))).toBe('down');
		expect(actionFor(bindings, key('j', {}, { tagName: 'INPUT' }))).toBeNull();
		expect(actionFor(bindings, key('k', { ctrlKey: true }, { tagName: 'INPUT' }))).toBe('palette');
		expect(actionFor(bindings, key('q'))).toBeNull();
	});
});
