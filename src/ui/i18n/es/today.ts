/** The «Hoy» screen: day plan, capacity, proposal, pending tasks and their rows. */
export const today = {
	status: {
		opening: 'abriendo la base de datos…',
		noDatabase: 'sin base de datos: {message}',
		loaded: (isToday: boolean, date: string, count: number, capacity: string) =>
			`${isToday ? 'hoy ' : ''}${date} · ${count} ${count === 1 ? 'tarea' : 'tareas'} · ${capacity} de capacidad`
	},
	dayLabel: {
		today: 'hoy',
		other: 'ese día'
	},
	header: {
		today: 'Hoy',
		day: 'Día',
		prevTip: 'Ver el plan del día anterior (←)',
		prev: 'Día anterior',
		todayTip: 'Volver al plan de hoy',
		todayButton: 'hoy',
		nextTip: 'Ver el plan del día siguiente (→)',
		next: 'Día siguiente'
	},
	propose: {
		button: 'Proponer plan',
		tip: 'Propone qué tareas caben en la capacidad del día según su columna y su estimación; luego la aceptas o la descartas'
	},
	sync: {
		savedCopy: 'Muestro lo guardado a las {time}',
		onReconnect: 'El tiempo imputado se sube al reconectar; lo demás funciona sin red.'
	},
	capacity: {
		planned: 'Planificado',
		capacity: 'Capacidad',
		input: 'Capacidad del día en horas (c)',
		hoursUnit: 'h',
		reserved: 'Reservado',
		reservedTip: 'Bloques fijos de este día: {blocks}. Se descuentan de la capacidad y se cambian en Ajustes › Preferencias',
		tracked: 'Imputado {day}',
		overload: '{amount} de más',
		remaining: 'Caben {amount} más'
	},
	proposal: {
		title: 'Propuesta de plan',
		nothingFits: 'No hay tareas estimadas que quepan en lo que queda del día.',
		summary: '{count|Entra|Entran} {count} {count|tarea|tareas}; quedarían {remaining} libres.',
		doesNotFit: 'no cabe',
		accept: 'Aceptar',
		acceptTip: 'Añadir las tareas propuestas al plan del día',
		discard: 'Descartar',
		discardTip: 'Descartar la propuesta sin cambiar el plan'
	},
	plan: {
		title: 'Plan del día',
		count: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
		reorder: 'Reordenar',
		emptyTitle: 'Tu día aún no tiene plan',
		emptyHint: 'Pulsa P sobre una tarea de Pendientes o deja que Nexus proponga un plan que quepa en tus {capacity}.',
		addTask: 'Añadir tarea',
		addTaskTip: 'Escribir el número de una issue o el título de una tarea para añadirla al plan',
		remove: 'Quitar del plan (P)',
		removeTip: 'Quitar del plan de este día; la tarea sigue en Pendientes (P)'
	},
	columns: {
		task: 'Tarea',
		id: 'ID',
		column: 'Columna',
		pr: 'PR',
		estimated: 'Estimado',
		tracked: 'Imputado'
	},
	pending: {
		title: 'Pendientes',
		count: '{count} {count|abierta|abiertas} sin planificar',
		newPlaceholder: 'Nueva tarea pendiente… escribe el título y pulsa Enter',
		newLabel: 'Nueva tarea pendiente',
		plan: '+ día',
		planTip: 'Planificar para este día (P)',
		empty: 'No hay tareas pendientes fuera del plan. Escribe arriba para añadir una.'
	},
	shortcuts: {
		move: 'moverse',
		detail: 'detalle',
		timer: 'cronómetro',
		complete: 'completar',
		plan: 'planificar / quitar',
		estimate: 'estimar',
		log: 'imputar'
	},
	completed: 'Completada (x)',
	row: {
		local: 'local',
		openDetail: '{title} · abrir el detalle',
		comments: '{count} {count|comentario|comentarios} en GitHub',
		estimated: 'estimado',
		untracked: 'sin imputar',
		tracked: 'imputado',
		trackedTip: (day: string, total: string | null) => `Imputado ${day}${total === null ? '' : ` · ${total} en total`}`,
		timerPauseTip: 'Pausar el cronómetro de esta tarea (Ctrl .)',
		timerStartTip: 'Cronometrar esta tarea; para el que estuviera en marcha (Ctrl ↵)',
		timerPause: 'Pausar cronómetro',
		timerStart: 'Iniciar cronómetro',
		logMenu: {
			button: 'Imputar tiempo (I)',
			buttonTip: 'Imputar tiempo: +15 min, +30 min, +1 h u otra cantidad (I)',
			label: 'Imputar tiempo',
			presetTip: 'Imputar {amount} terminando ahora',
			preset: (minutes: number) => (minutes === 60 ? '+1 h' : `+${minutes} min`),
			other: 'Otra cantidad…',
			otherTip: 'Escribir cuánto: 45, 1h, 1h30',
			otherPlaceholder: '45, 1h, 1h30',
			otherLabel: 'Tiempo a imputar',
			otherInvalid: 'Usa 1h, 90m o 1h30m'
		}
	},
	planAdd: {
		placeholder: 'Añadir al plan… #número de issue o título, y Enter',
		label: 'Añadir al plan por número de issue o título',
		planTip: 'Planificar esta tarea para el día',
		createTip: 'Crear una tarea local con este título y planificarla',
		create: 'Crear tarea «{title}»',
		newLocal: 'nueva local',
		alreadyPlanned: '{ref} ya está en el plan',
		notImported: 'No hay ninguna tarea abierta con la issue {ref}. Sincroniza el Project o comprueba el número.'
	},
	density: {
		label: 'Densidad de la lista',
		compact: 'Compacta',
		compactTip: 'Una línea por tarea; cabe más en pantalla (V D)',
		comfortable: 'Cómoda',
		comfortableTip: 'Dos líneas con repo, etiquetas, PR y checks (V D)'
	}
} as const;
