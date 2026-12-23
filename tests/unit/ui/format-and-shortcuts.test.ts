import { describe, expect, it } from 'vitest';
import { age, blockRange, formatClock, formatMinutes, parseClock, parseDuration, shiftDate } from '../../../src/ui/format';
import { actionFor, shortcutOf } from '../../../src/ui/shortcuts';
import { activeScreen, helpFor } from '../../../src/ui/shortcut-help';

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}, target: unknown = null) => ({
	key: k,
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	shiftKey: false,
	target: target as EventTarget | null,
	...mods
});

describe('Time formatting', () => {
	it('short age: now, minutes, hours and days', () => {
		const now = Date.UTC(2026, 11, 10, 12);
		expect([age(now - 30_000, now), age(now - 14 * 60_000, now), age(now - 2 * 3_600_000, now), age(now - 5 * 86_400_000, now)]).toEqual(['ahora', '14 min', '2 h', '5 d']);
	});

	it.each([
		[0, '0m'],
		[45, '45m'],
		[120, '2h'],
		[90, '1h 30m']
	])('%i minutes are shown as %s', (minutes, text) => {
		expect(formatMinutes(minutes)).toBe(text);
	});

	it('the timer shows hours, minutes and seconds', () => {
		expect(formatClock(3_723_000)).toBe('1:02:03');
		expect(formatClock(-5)).toBe('0:00:00');
	});

	it('accepts times written in several ways and rejects impossible ones', () => {
		expect(['9', '09', '930', '0930', '9:30', '9.30', '9h30', '9h'].map(parseClock)).toEqual([540, 540, 570, 570, 570, 570, 570, 540]);
		expect(parseClock('17:05')).toBe(17 * 60 + 5);
		expect(['24:00', '9:60', '9:5', 'nueve', '', '12345'].map(parseClock)).toEqual([null, null, null, null, null, null]);
	});

	it('a block runs from start to end on the chosen day, in local time', () => {
		expect(blockRange('2026-11-30', '9:00', '10:30')).toEqual({
			start: new Date(2026, 10, 30, 9, 0).getTime(),
			end: new Date(2026, 10, 30, 10, 30).getTime()
		});
		expect(blockRange('2026-11-30', '23:30', '0:15')?.end).toBe(new Date(2026, 10, 30, 0, 15).getTime());
		expect(blockRange('2026-11-30', '9', 'luego')).toBeNull();
	});

	it('understands durations written in minutes, hours or both', () => {
		expect(['90', '90m', '2h', '1h30', '1h 30m', '1,5h', '1.5h', '45 min'].map(parseDuration)).toEqual([90, 90, 120, 90, 90, 90, 90, 45]);
		expect(['', '0', 'h', 'dos horas', '-5'].map(parseDuration)).toEqual([null, null, null, null, null]);
	});

	it('shifts civil dates across months and years', () => {
		expect(shiftDate('2026-11-30', 1)).toBe('2026-12-01');
		expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
	});
});

describe('Keyboard shortcuts', () => {
	it('Shift with a letter or a named key is another shortcut; with a symbol it is part of the key', () => {
		expect(shortcutOf(key('E', { shiftKey: true }))).toBe('shift+e');
		expect(shortcutOf(key('E'))).toBe('e');
		expect(shortcutOf(key('ArrowRight', { shiftKey: true }))).toBe('shift+arrowright');
		expect(shortcutOf(key('?', { shiftKey: true }))).toBe('?');
	});

	const bindings = { 'ctrl+k': 'palette', j: 'down', 'alt+arrowup': 'up' };

	it('normalises modifiers; Cmd counts as Ctrl', () => {
		expect(shortcutOf(key('K', { ctrlKey: true }))).toBe('ctrl+k');
		expect(shortcutOf(key('k', { metaKey: true }))).toBe('ctrl+k');
		expect(shortcutOf(key('ArrowUp', { altKey: true }))).toBe('alt+arrowup');
	});

	it('single keys are not shortcuts while typing in a field', () => {
		expect(actionFor(bindings, key('j'))).toBe('down');
		expect(actionFor(bindings, key('j', {}, { tagName: 'INPUT' }))).toBeNull();
		expect(actionFor(bindings, key('k', { ctrlKey: true }, { tagName: 'INPUT' }))).toBe('palette');
		expect(actionFor(bindings, key('q'))).toBeNull();
	});
});

describe('Shortcut help for each screen', () => {
	const titles = (groups: readonly { title: string }[]) => groups.map((g) => g.title);

	it('on Today it highlights the global ones and those of Today; the rest is set apart', () => {
		const help = helpFor('/', false);
		expect(titles(help.active)).toEqual(['En cualquier pantalla', 'Hoy']);
		expect(titles(help.others)).toEqual(['Semana', 'Bandeja', 'Inbox de GitHub', 'Sin estimar', 'Kanban', 'Detalle de una tarea', 'Ajustes', 'Command Palette']);
	});

	it('with the detail open over the Inbox, those of the detail and those of the Inbox', () => {
		expect(titles(helpFor('/inbox', true).active)).toEqual(['En cualquier pantalla', 'Bandeja', 'Detalle de una tarea']);
		expect(titles(helpFor('/tasks/abc', false).active)).toEqual(['En cualquier pantalla', 'Detalle de una tarea']);
	});

	it('in Settings, the global ones and those of its subpages; Tauri gives the root as an empty string', () => {
		expect(titles(helpFor('/settings/cuenta', false).active)).toEqual(['En cualquier pantalla', 'Ajustes']);
		expect(activeScreen('', false)).toBe('today');
		expect(activeScreen('/kanban', false)).toBe('kanban');
		expect(activeScreen('/estimate', false)).toBe('estimate');
		expect(activeScreen('/github', false)).toBe('github');
	});
});
