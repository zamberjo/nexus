import type { Language, LanguagePreference } from '#core/application/ports/appearance-settings';

const FALLBACK: Language = 'en';

/** Region for dates when the system is in another language. */
const DEFAULT_LOCALE: Readonly<Record<Language, string>> = { es: 'es-ES', en: 'en-GB', pt: 'pt-PT', it: 'it-IT', fr: 'fr-FR' };

const languageOf = (locale: string) => locale.toLowerCase().split(/[-_]/)[0];

/** The chosen language or, following the system, the system's; English if Nexus doesn't speak it. */
export function resolveLanguage(preference: LanguagePreference, systemLocale: string, spoken: readonly Language[]): Language {
	return preference === 'system' ? (spoken.find((l) => l === languageOf(systemLocale)) ?? FALLBACK) : preference;
}

/** Locale for dates: the system's keeps its regional format if it is in the same language. */
export function localeFor(language: Language, systemLocale: string): string {
	if (languageOf(systemLocale) !== language) return DEFAULT_LOCALE[language];
	try {
		return Intl.getCanonicalLocales(systemLocale.replace('_', '-'))[0] ?? DEFAULT_LOCALE[language];
	} catch {
		return DEFAULT_LOCALE[language];
	}
}
