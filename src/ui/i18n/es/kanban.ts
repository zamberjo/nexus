export const kanban = {
	title: 'Kanban',
	views: {
		label: 'Vista',
		kanban: 'Kanban',
		list: 'Lista',
		listTip: 'Bandeja en lista (V L)',
		table: 'Tabla',
		tableTip: 'Bandeja en tabla (V T)'
	},
	projectLabel: 'Project',
	legend: {
		label: 'Columnas',
		title: 'Columnas',
		expandTip: 'Desplegar la columna {name}',
		foldTip: 'Plegar la columna {name} en una pestaña'
	},
	excluded: {
		showTip: 'Enseñar las columnas que el filtro de importación excluye: sus tareas no se sincronizan',
		hideTip: 'Ocultar las columnas que no se sincronizan (se cambian en Ajustes, en el filtro del Project)',
		show: (n: number) => `Mostrar ${n} ${n === 1 ? 'columna' : 'columnas'} sin sincronizar`,
		hide: 'Ocultar las columnas sin sincronizar',
		notice: 'Columna excluida del filtro: la tarea saldrá de Nexus en la próxima sincronización.'
	},
	sync: {
		savedCopy: 'Muestro el tablero de las {time}',
		onReconnect: 'Lo que muevas se guarda y se sube al reconectar.'
	},
	empty: {
		title: 'Todavía no sigues ningún Project de GitHub',
		body: 'Añade uno en Ajustes y sus columnas aparecerán aquí.',
		action: 'Añadir Project en Ajustes',
		actionTip: 'Ir a Ajustes › Projects'
	},
	column: {
		showLabel: 'Mostrar la columna {name} ({count})',
		showTip: 'Mostrar la columna {name} ({count}) (Shift →)',
		label: 'Columna {name}',
		estimateTip: 'Suma de lo estimado en la columna',
		tasksLabel: 'tareas de {name}',
		empty: 'Sin tareas',
		without: 'Sin columna',
		withoutTasksLabel: 'tareas sin columna'
	},
	card: {
		local: 'local',
		running: 'Cronometrando',
		openTip: '{title} · abrir el detalle',
		sprint: 'Sprint',
		domain: 'Domain',
		comments: '{count} {count|comentario|comentarios}',
		moveLeftTip: 'Mover a la columna anterior; GitHub se actualiza al sincronizar (Alt ←)',
		moveLeft: 'Mover a la columna anterior',
		moveRightTip: 'Mover a la columna siguiente; GitHub se actualiza al sincronizar (Alt →)',
		moveRight: 'Mover a la columna siguiente',
		timerTip: 'Cronometrar esta tarea (Ctrl ↵)',
		timer: 'Cronometrar'
	},
	scroll: {
		position: '{shown} de {total} columnas',
		previous: 'Columnas anteriores (Shift ←)',
		next: 'Columnas siguientes (Shift →)'
	},
	footer: {
		pick: 'elegir tarjeta',
		move: 'mover de columna',
		detail: 'detalle',
		plan: 'planificar hoy',
		timer: 'cronómetro',
		columns: 'columnas'
	},
	toast: {
		planned: '«{title}» en el plan de hoy',
		moveFailed: 'No se pudo mover «{title}» a {column}: {error}'
	},
	/** Small chips shared by the board and other screens. */
	chips: {
		priorityTip: 'Prioridad {name}',
		prTip: 'PR #{number} · {state} · {title}',
		moveToColumn: 'Mover a columna',
		noColumn: 'sin columna',
		sprintShort: 'S{number}'
	}
} as const;
