/**
 * Subpáginas de Ajustes (rediseño 1.1), en el orden de la navegación lateral:
 * cada una con su atajo (1–6), título y subtítulo. La ruta es
 * `/settings/<id>`; `/settings` lleva a la primera.
 */
export const SETTINGS_SECTIONS = [
	{ id: 'apariencia', title: 'Apariencia', subtitle: 'Tema y densidad de las listas.' },
	{ id: 'preferencias', title: 'Preferencias', subtitle: 'Estimación, cronómetro e inactividad.' },
	{ id: 'cuenta', title: 'Cuenta de GitHub', subtitle: 'Con qué cuenta lee Nexus tus Projects.' },
	{ id: 'projects', title: 'Projects', subtitle: 'Los Projects de GitHub que sigue Nexus.' },
	{ id: 'inbox', title: 'Inbox de GitHub', subtitle: 'Qué repos sigues y tus búsquedas guardadas.' },
	{ id: 'datos', title: 'Datos', subtitle: 'Todo vive en tu equipo (local-first).' }
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

export function settingsSection(id: string | undefined): (typeof SETTINGS_SECTIONS)[number] | null {
	return SETTINGS_SECTIONS.find((s) => s.id === id) ?? null;
}

/** Sección que abre la tecla `1`–`6`, o `null`. */
export function sectionForKey(key: string): SettingsSectionId | null {
	const digit = /^[1-6]$/.test(key) ? Number(key) : null;
	return digit === null ? null : SETTINGS_SECTIONS[digit - 1]!.id;
}
