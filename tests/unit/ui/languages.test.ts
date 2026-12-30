import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '#core/application/ports/appearance-settings';
import { catalogs } from '../../../src/ui/i18n';
import { localeFor, resolveLanguage } from '../../../src/ui/i18n/language';
import type { Catalog, Message } from '../../../src/ui/i18n/catalog';

function leaves(catalog: Catalog, prefix = ''): Map<string, Message> {
	return new Map(Object.entries(catalog).flatMap(([key, value]) => (typeof value === 'object' ? [...leaves(value, `${prefix}${key}.`)] : [[prefix + key, value] as const])));
}
const placeholders = (message: string) => [...new Set([...message.matchAll(/\{(\w+)[^}]*\}/g)].map((m) => m[1]))].sort();
/** What a function message says for one, several and none. The only one that takes a list gets a list. */
function said(key: string, message: Message): string[] {
	const call = message as (...a: unknown[]) => string;
	return key === 'settings.preferences.estimate.invalid' ? [call(['x', 'y'])] : [1, 3, 0].map((n) => call(n, n, n, n));
}
/** The timer is «cronómetro» in Portuguese too. */
const SPANISH = /[¿¡ñ]|\b(tarea|tareas|para hoy|cronómetros?|Ajustes|Bandeja)\b/;
const spanish = leaves(catalogs.es);

describe.each(LANGUAGES.filter((l) => l !== 'es'))('Catalog in %s', (language) => {
	const translated = leaves(catalogs[language]);

	it('has the same messages, with the same placeholders', () => {
		expect([...translated.keys()].sort()).toEqual([...spanish.keys()].sort());
		const different = [...spanish].filter(([key, es]) => {
			const other = translated.get(key);
			if (typeof es !== 'string' || typeof other !== 'string') return typeof es !== typeof other;
			return JSON.stringify(placeholders(es)) !== JSON.stringify(placeholders(other));
		});
		expect(different.map(([key]) => key)).toEqual([]);
	});

	it('leaves no message empty nor any Spanish behind', () => {
		const texts = [...translated].flatMap(([key, m]) => (typeof m === 'string' ? [[key, m] as const] : said(key, m).map((s) => [key, s] as const)));
		const empty = texts.filter(([key, s]) => s.trim() === '' && typeof translated.get(key) === 'string');
		const leftovers = texts.filter(([, s]) => SPANISH.test(language === 'pt' ? s.replace(/cronómetro/g, '') : s));
		expect(empty).toEqual([]);
		expect(leftovers).toEqual([]);
	});
});

describe('Language of the interface', () => {
	it("follows the system's, and falls back to English", () => {
		expect(['es_ES.UTF-8', 'pt-BR', 'fr', 'de-DE', 'C'].map((locale) => resolveLanguage('system', locale, LANGUAGES))).toEqual(['es', 'pt', 'fr', 'en', 'en']);
		expect(resolveLanguage('it', 'es-ES', LANGUAGES)).toBe('it');
	});

	it("keeps the system's region for dates only in the same language", () => {
		expect([localeFor('pt', 'pt-BR'), localeFor('en', 'en_US'), localeFor('en', 'es-ES'), localeFor('es', 'es_ES.UTF-8')]).toEqual(['pt-BR', 'en-US', 'en-GB', 'es-ES']);
	});
});
