/** Atajos de teclado para la ayuda de `?`, por pantalla. Las teclas son las de `Kbd`. */
export type HelpScreen = 'global' | 'today' | 'inbox' | 'estimate' | 'kanban' | 'detail' | 'palette';
export interface ShortcutGroup {
	readonly title: string;
	/** Pantalla a la que pertenece: la ayuda resalta las de la pantalla activa. `global`: siempre visibles. */
	readonly screen: HelpScreen;
	readonly items: readonly { readonly keys: readonly string[]; readonly label: string }[];
}

export const SHORTCUT_HELP: readonly ShortcutGroup[] = [
	{
		title: 'En cualquier pantalla',
		screen: 'global',
		items: [
			{ keys: ['Ctrl', 'K'], label: 'Command Palette' },
			{ keys: ['Alt', '1'], label: 'Ir a Hoy' },
			{ keys: ['Alt', '2'], label: 'Ir a la Bandeja' },
			{ keys: ['Alt', '3'], label: 'Ir al Kanban' },
			{ keys: ['Alt', '4'], label: 'Ir a «Sin estimar»' },
			{ keys: ['Ctrl', ','], label: 'Ajustes' },
			{ keys: ['Ctrl', '.'], label: 'Pausar o reanudar el cronómetro' },
			{ keys: ['Ctrl', 'B'], label: 'Ocultar o mostrar la barra lateral' },
			{ keys: ['Ctrl', 'Z'], label: 'Deshacer la última acción' },
			{ keys: ['?'], label: 'Esta ayuda' }
		]
	},
	{
		title: 'Hoy',
		screen: 'today',
		items: [
			{ keys: ['J'], label: 'Siguiente tarea (también ↓)' },
			{ keys: ['K'], label: 'Tarea anterior (también ↑)' },
			{ keys: ['↵'], label: 'Cronometrar la seleccionada' },
			{ keys: ['X'], label: 'Completar o reabrir' },
			{ keys: ['P'], label: 'Planificar o quitar del día' },
			{ keys: ['E'], label: 'Estimar' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['C'], label: 'Editar la capacidad del día' },
			{ keys: ['Alt', '↑'], label: 'Subir en el plan (Alt+↓ baja)' },
			{ keys: ['V', 'D'], label: 'Alternar densidad compacta / cómoda' }
		]
	},
	{
		title: 'Bandeja',
		screen: 'inbox',
		items: [
			{ keys: ['J'], label: 'Siguiente (K, anterior)' },
			{ keys: ['↵'], label: 'Abrir en el drawer' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['Espacio'], label: 'Seleccionar para acciones en lote' },
			{ keys: ['/'], label: 'Buscar' },
			{ keys: ['V', 'L'], label: 'Lista (V T tabla, V R roadmap, V K Kanban)' },
			{ keys: ['V', 'D'], label: 'Alternar densidad compacta / cómoda' },
			{ keys: ['Esc'], label: 'Quitar la selección' }
		]
	},
	{
		title: 'Sin estimar',
		screen: 'estimate',
		items: [
			{ keys: ['J'], label: 'Siguiente tarea (K, anterior)' },
			{ keys: ['1'], label: 'Primera estimación de un clic (2, 3… las siguientes)' },
			{ keys: ['E'], label: 'Otra estimación (horas y minutos)' },
			{ keys: ['↵'], label: 'Abrir el detalle' }
		]
	},
	{
		title: 'Kanban',
		screen: 'kanban',
		items: [
			{ keys: ['←'], label: 'Mover la tarjeta con foco a la columna anterior (→ siguiente)' },
			{ keys: ['↵'], label: 'Abrir la tarjeta' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' }
		]
	},
	{
		title: 'Detalle de una tarea',
		screen: 'detail',
		items: [
			{ keys: ['J'], label: 'Tarea siguiente (K, anterior)' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['F'], label: 'Pantalla completa' },
			{ keys: ['Esc'], label: 'Cerrar (a pantalla completa, F o Esc vuelve al panel)' }
		]
	},
	{
		title: 'Command Palette',
		screen: 'palette',
		items: [
			{ keys: ['↵'], label: 'Abrir la tarea o elegir' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar la tarea' },
			{ keys: ['Alt', '↵'], label: 'Planificarla para hoy' },
			{ keys: ['Shift', '↵'], label: 'Crear una tarea con lo escrito' },
			{ keys: ['Esc'], label: 'Volver atrás o cerrar' }
		]
	}
];

/** Pantalla activa según la ruta; con el detalle abierto (drawer o pantalla completa) manda el detalle. */
export function activeScreen(path: string, drawerOpen: boolean): HelpScreen | null {
	if (drawerOpen || path.startsWith('/tasks/')) return 'detail';
	if (path === '/' || path === '') return 'today';
	if (path.startsWith('/inbox')) return 'inbox';
	if (path.startsWith('/estimate')) return 'estimate';
	if (path.startsWith('/kanban')) return 'kanban';
	return null;
}

/**
 * Qué enseña la ayuda: los atajos globales y los de la pantalla activa (si el
 * detalle está abierto sobre una lista, también los de esa lista); el resto,
 * solo al pedirlos.
 */
export function helpFor(path: string, drawerOpen: boolean): { readonly active: readonly ShortcutGroup[]; readonly others: readonly ShortcutGroup[] } {
	const screen = activeScreen(path, drawerOpen);
	const below = drawerOpen ? activeScreen(path, false) : null;
	const shown = (g: ShortcutGroup) => g.screen === 'global' || g.screen === screen || g.screen === below;
	return { active: SHORTCUT_HELP.filter(shown), others: SHORTCUT_HELP.filter((g) => !shown(g)) };
}
