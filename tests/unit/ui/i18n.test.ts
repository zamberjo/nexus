import { describe, expect, it } from 'vitest';
import { format, lookup } from '../../../src/ui/i18n/catalog';
import { t } from '../../../src/ui/i18n';

describe('Message catalog', () => {
	it('fills {placeholders} and leaves unknown ones as they are', () => {
		expect(format('Hola, {name}: {n} tareas', [{ name: 'Ana', n: 3 }])).toBe('Hola, Ana: 3 tareas');
		expect(format('Falta {x}', [{}])).toBe('Falta {x}');
	});

	it('chooses between singular and plural, with the rule of the language', () => {
		const message = '{count} {count|tarea|tareas}';
		expect([0, 1, 2].map((count) => format(message, [{ count }]))).toEqual(['0 tareas', '1 tarea', '2 tareas']);
		expect(format('{count} {count|tâche|tâches}', [{ count: 0 }], (n) => n < 2)).toBe('0 tâche');
		expect(format(message, [{}])).toBe(message);
		expect(t('inbox.count.tasks', { count: 1 })).toBe('1 tarea');
		// @ts-expect-error the choice needs its count
		expect(t('inbox.count.tasks')).toContain('{count');
	});

	it('calls function messages with their own arguments', () => {
		expect(t('common.minutesCount', 1)).toBe('1 minuto');
		expect(t('common.minutesCount', 5)).toBe('5 minutos');
	});

	it('checks keys and placeholders at compile time', () => {
		expect(t('common.syncedAt', { time: '17:19' })).toBe('Sincronizado a las 17:19');
		// @ts-expect-error unknown key
		expect(() => t('common.nope')).toThrow();
		// @ts-expect-error the {time} placeholder needs a value
		expect(t('common.syncedAt')).toBe('Sincronizado a las {time}');
	});

	it('looks keys up by dotted path and fails loudly on a missing one', () => {
		expect(t('common.retry')).toBe('Reintentar');
		expect(() => lookup({ a: { b: 'x' } }, 'a.c')).toThrow('missing message a.c');
		expect(() => lookup({ a: { b: 'x' } }, 'a')).toThrow('is a section');
	});
});
