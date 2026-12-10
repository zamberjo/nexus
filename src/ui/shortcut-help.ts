/** Atajos de teclado para la ayuda de `?`, por pantalla. Las teclas son las de `Kbd`. */
export interface ShortcutGroup {
	readonly title: string;
	readonly items: readonly { readonly keys: readonly string[]; readonly label: string }[];
}

export const SHORTCUT_HELP: readonly ShortcutGroup[] = [
	{
		title: 'En cualquier pantalla',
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
		items: [
			{ keys: ['J'], label: 'Siguiente (K, anterior)' },
			{ keys: ['↵'], label: 'Abrir en el drawer' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['Espacio'], label: 'Seleccionar para acciones en lote' },
			{ keys: ['/'], label: 'Buscar' },
			{ keys: ['V', 'L'], label: 'Lista (V T tabla, V K Kanban)' },
			{ keys: ['V', 'D'], label: 'Alternar densidad compacta / cómoda' },
			{ keys: ['Esc'], label: 'Quitar la selección' }
		]
	},
	{
		title: 'Sin estimar',
		items: [
			{ keys: ['J'], label: 'Siguiente tarea (K, anterior)' },
			{ keys: ['1'], label: 'Primera estimación de un clic (2, 3… las siguientes)' },
			{ keys: ['E'], label: 'Otra estimación (horas y minutos)' },
			{ keys: ['↵'], label: 'Abrir el detalle' }
		]
	},
	{
		title: 'Kanban',
		items: [
			{ keys: ['←'], label: 'Mover la tarjeta con foco a la columna anterior (→ siguiente)' },
			{ keys: ['↵'], label: 'Abrir la tarjeta' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' }
		]
	},
	{
		title: 'Detalle de una tarea',
		items: [
			{ keys: ['J'], label: 'Tarea siguiente (K, anterior)' },
			{ keys: ['O'], label: 'Abrir la issue en GitHub' },
			{ keys: ['Esc'], label: 'Cerrar' }
		]
	},
	{
		title: 'Command Palette',
		items: [
			{ keys: ['↵'], label: 'Abrir la tarea o elegir' },
			{ keys: ['Ctrl', '↵'], label: 'Cronometrar la tarea' },
			{ keys: ['Alt', '↵'], label: 'Planificarla para hoy' },
			{ keys: ['Shift', '↵'], label: 'Crear una tarea con lo escrito' },
			{ keys: ['Esc'], label: 'Volver atrás o cerrar' }
		]
	}
];
