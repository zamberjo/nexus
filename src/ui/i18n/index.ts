import { LANGUAGES, type Language, type LanguagePreference } from '#core/application/ports/appearance-settings';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pt } from './pt';
import { format, lookup, type Catalog, type MessageArgs, type MessageAt, type MessageKey } from './catalog';
import { localeFor, resolveLanguage } from './language';

/**
 * User-facing text. Every visible string goes through `t`. Keys, placeholders
 * and arguments are type-checked against `es`, and every other catalog has to
 * have the same shape (`Translation`).
 */
type Messages = typeof es;
export type Key = MessageKey<Messages>;

export const catalogs: Readonly<Record<Language, Catalog>> = { es, en, pt, it, fr };

/** Copy of the preference: many texts are read while modules load, before SQLite can answer. */
export const LANGUAGE_CACHE_KEY = 'nexus.language';

function cachedPreference(): LanguagePreference {
	try {
		const stored = localStorage.getItem(LANGUAGE_CACHE_KEY);
		return LANGUAGES.find((l) => l === stored) ?? 'system';
	} catch {
		return 'system';
	}
}

const inApp = typeof window !== 'undefined';
/** Rust says it (`system_locale` in `lib.rs`): the webview's own may be the one it was built in. */
const systemLocale = inApp ? ((window as { __NEXUS_LOCALE__?: string }).__NEXUS_LOCALE__ ?? navigator.language) : 'es-ES';

export const systemLanguage = resolveLanguage('system', systemLocale, LANGUAGES);
/** Fixed until the window reloads. */
export const language = inApp ? resolveLanguage(cachedPreference(), systemLocale, LANGUAGES) : 'es';
/** For `Intl` and `toLocale…`. */
export const locale = localeFor(language, systemLocale);
if (inApp) document.documentElement.lang = language;

/** In French, 0 is singular too. */
const plurals = new Intl.PluralRules(locale);
const isOne = (n: number) => plurals.select(n) === 'one';

export function t<K extends Key>(key: K, ...args: MessageArgs<MessageAt<Messages, K>>): string {
	return format(lookup(catalogs[language], key), args, isOne);
}
