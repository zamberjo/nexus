/** Atajos de teclado para la ayuda de `?`, por pantalla. Las teclas son las de `Kbd`. */
export type HelpScreen = 'global' | 'today' | 'inbox' | 'github' | 'estimate' | 'kanban' | 'detail' | 'settings' | 'palette';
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
			{ keys: ['Alt', '4'], label: 'Ir al Inbox de GitHub' },
			{ keys: ['Alt', '5'], label: 'Ir a «Sin estimar»' },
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
			{ keys: ['↵'], label: 'Abrir el detalle' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar la seleccionada' },
			{ keys: ['I'], label: 'Imputar tiempo (1 +15 min · 2 +30 min · 3 +1 h · T otra)' },
			{ keys: ['←'], label: 'Día anterior (→ siguiente)' },
			{ keys: ['R'], label: 'Reintentar la sincronización si falló' },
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
		title: 'Inbox de GitHub',
		screen: 'github',
		items: [
			{ keys: ['J'], label: 'Siguiente (K, anterior)' },
			{ keys: ['↵'], label: 'Abrir el detalle' },
			{ keys: ['O'], label: 'Abrir en GitHub' },
			{ keys: ['E'], label: 'Marcar como hecho (Shift+E, todo el grupo)' },
			{ keys: ['S'], label: 'Posponer (1 tarde · 2 mañana · 3 semana · 4 elegir)' },
			{ keys: ['M'], label: 'Silenciar el hilo' },
			{ keys: ['U'], label: 'Marcar como leído o no leído' },
			{ keys: ['P'], label: 'Planificar hoy (en una PR, la issue que cierra)' },
			{ keys: ['I'], label: 'Abrir la issue que cierra la PR' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar (si ya es tarea)' },
			{ keys: ['1'], label: 'Filtrar por grupo (2, 3, 4; otra vez, todos)' },
			{ keys: ['V', 'G'], label: 'Agrupada (V L, lista densa)' },
			{ keys: ['/'], label: 'Buscar' },
			{ keys: ['R'], label: 'Responder en el detalle o reintentar sin red' },
			{ keys: ['Esc'], label: 'Cerrar el detalle' }
		]
	},
	{
		title: 'Sin estimar',
		screen: 'estimate',
		items: [
			{ keys: ['J'], label: 'Siguiente tarea (K, anterior)' },
			{ keys: ['1'], label: 'Primera estimación de un clic (2, 3… las siguientes)' },
			{ keys: ['E'], label: 'Escribir otra cantidad (1h30, 45m)' },
			{ keys: ['S'], label: 'Omitir la tarea y pasar a la siguiente' },
			{ keys: ['↵'], label: 'Abrir el detalle' }
		]
	},
	{
		title: 'Kanban',
		screen: 'kanban',
		items: [
			{ keys: ['Alt', '←'], label: 'Mover la tarjeta con foco a la columna anterior (Alt → siguiente)' },
			{ keys: ['↵'], label: 'Abrir la tarjeta' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar la tarjeta' },
			{ keys: ['P'], label: 'Planificar la tarjeta para hoy' },
			{ keys: ['Shift', '→'], label: 'Columnas siguientes o desplegar la plegada (Shift ← anteriores)' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' }
		]
	},
	{
		title: 'Detalle de una tarea',
		screen: 'detail',
		items: [
			{ keys: ['J'], label: 'Tarea siguiente (K, anterior)' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar o pausar' },
			{ keys: ['P'], label: 'Añadir al plan de hoy' },
			{ keys: ['I'], label: 'Imputar tiempo a mano' },
			{ keys: ['X'], label: 'Completar o reabrir' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['F'], label: 'Pantalla completa' },
			{ keys: ['Esc'], label: 'Cerrar (a pantalla completa, F o Esc vuelve al panel)' }
		]
	},
	{
		title: 'Ajustes',
		screen: 'settings',
		items: [
			{ keys: ['1'], label: 'Apariencia (2 Preferencias, 3 Cuenta, 4 Projects, 5 Inbox, 6 Datos)' }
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
			{ keys: ['Tab'], label: 'Filtrar por tipo: todo, tareas, acciones o pantallas' },
			{ keys: ['Esc'], label: 'Volver atrás o cerrar' }
		]
	}
];

/** Pantalla activa según la ruta; con el detalle abierto (drawer o pantalla completa) manda el detalle. */
export function activeScreen(path: string, drawerOpen: boolean): HelpScreen | null {
	if (drawerOpen || path.startsWith('/tasks/')) return 'detail';
	if (path === '/' || path === '') return 'today';
	if (path.startsWith('/inbox')) return 'inbox';
	if (path.startsWith('/github')) return 'github';
	if (path.startsWith('/estimate')) return 'estimate';
	if (path.startsWith('/kanban')) return 'kanban';
	if (path.startsWith('/settings')) return 'settings';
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
