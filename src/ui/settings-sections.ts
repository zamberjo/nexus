import { t } from './i18n';

/**
 * Ajustes subpages (redesign 1.1), in sidebar navigation order, each with its
 * shortcut (1–6), title and subtitle. The route is `/settings/<id>`;
 * `/settings` goes to the first one.
 */
export const SETTINGS_SECTIONS = [
	{ id: 'apariencia', title: t('settings.sections.appearance.title'), subtitle: t('settings.sections.appearance.subtitle') },
	{ id: 'preferencias', title: t('settings.sections.preferences.title'), subtitle: t('settings.sections.preferences.subtitle') },
	{ id: 'cuenta', title: t('settings.sections.account.title'), subtitle: t('settings.sections.account.subtitle') },
	{ id: 'projects', title: t('settings.sections.projects.title'), subtitle: t('settings.sections.projects.subtitle') },
	{ id: 'inbox', title: t('settings.sections.inbox.title'), subtitle: t('settings.sections.inbox.subtitle') },
	{ id: 'datos', title: t('settings.sections.data.title'), subtitle: t('settings.sections.data.subtitle') }
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

export function settingsSection(id: string | undefined): (typeof SETTINGS_SECTIONS)[number] | null {
	return SETTINGS_SECTIONS.find((s) => s.id === id) ?? null;
}

/** Section opened by key `1`–`6`, or `null`. */
export function sectionForKey(key: string): SettingsSectionId | null {
	const digit = /^[1-6]$/.test(key) ? Number(key) : null;
	return digit === null ? null : SETTINGS_SECTIONS[digit - 1]!.id;
}
