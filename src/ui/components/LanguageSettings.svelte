<script lang="ts">
	import { LANGUAGES, type LanguagePreference } from '#core/application/ports/appearance-settings';
	import { systemLanguage, t } from '../i18n';
	import { languagePreference, setLanguage } from '../language';

	/** Each language in its own words: whoever needs this may not read the current one. */
	const NAMES = { es: 'Español', en: 'English', pt: 'Português', it: 'Italiano', fr: 'Français' } as const;
	let preference = $state<LanguagePreference>('system');
	$effect(() => {
		void languagePreference().then((saved) => (preference = saved));
	});
</script>

<div class="flex items-center gap-4 border-b border-border pb-5">
	<div class="flex-1">
		<h3 class="text-[13.5px] font-semibold">{t('settings.language.title')}</h3>
		<p class="mt-1 text-xs text-text-3">{t('settings.language.help')}</p>
	</div>
	<select class="nx-field w-[200px]" aria-label={t('settings.language.title')} value={preference} onchange={(e) => setLanguage(e.currentTarget.value as LanguagePreference)} data-testid="language">
		<option value="system">{t('settings.language.system', { language: NAMES[systemLanguage] })}</option>
		{#each LANGUAGES as language (language)}<option value={language} lang={language}>{NAMES[language]}</option>{/each}
	</select>
</div>
