/** The «Bandeja» screen (/inbox): list, table, roadmap, filters and saved views. */
export const inbox = {
	title: 'Bandeja',
	local: 'local',
	openDetailTip: '{title} · abrir el detalle',
	plannedToday: 'Planificada para hoy',
	layout: {
		group: 'Vista',
		tableOrRoadmap: 'Tabla o roadmap',
		kanban: 'Kanban',
		kanbanTip: 'Ver el Kanban (V K)',
		list: 'Lista',
		listTip: 'Ver la Bandeja como lista (V L)',
		table: 'Tabla',
		tableTip: 'Ver la Bandeja como tabla (V T)',
		roadmap: 'Roadmap',
		roadmapTip: 'Ver las tareas con fecha límite sobre el calendario (V R)'
	},
	savedViews: {
		save: 'Guardar vista',
		saveTip: 'Guardar la búsqueda, los filtros y la vista con un nombre; aparece en la barra lateral',
		namePlaceholder: 'Nombre de la vista…',
		name: 'Nombre de la vista',
		confirm: 'Guardar',
		confirmTip: 'Guardar la vista con este nombre',
		saved: 'Vista «{name}» guardada'
	},
	filters: {
		add: 'Filtro',
		addTip: 'Añadir un filtro: repositorio, label, persona, columna, estado de la PR…',
		filterBy: 'Filtrar por {kind}',
		toggleOther: 'Activar o quitar el filtro «{name}»',
		back: 'Volver a los tipos de filtro',
		remove: 'Quitar filtro {name}',
		removeTip: 'Quitar este filtro',
		search: 'Buscar en la vista',
		searchPlaceholder: 'Buscar en la vista…',
		plannedToday: 'Planificadas hoy',
		unestimated: 'Sin estimar',
		includeCompleted: 'Incluir completadas',
		kind: {
			repo: 'repo',
			label: 'label',
			assignee: 'assignee',
			column: 'columna',
			pr: 'PR'
		},
		chip: {
			today: 'hoy',
			planned: 'planificadas',
			notPlanned: 'sin planificar',
			estimate: 'estimación',
			unestimated: 'sin estimar',
			completed: 'completadas',
			included: 'incluidas'
		}
	},
	count: {
		tasks: '{count} {count|tarea|tareas}',
		dated: '{count} con fecha',
		estimated: 'estimadas'
	},
	group: {
		tip: 'Agrupar la lista por columna, repositorio, prioridad o persona',
		label: 'Agrupar',
		by: 'Agrupar por',
		option: 'Grupo: {name}',
		none: 'Ninguno',
		column: 'Columna',
		repo: 'Repositorio',
		priority: 'Prioridad',
		assignee: 'Assignee',
		all: 'Todas',
		localTasks: 'Tareas locales',
		noColumn: 'Sin columna',
		unassigned: 'Sin asignar',
		expand: 'Desplegar',
		fold: 'Plegar',
		toggle: '{action} {name}',
		toggleTip: '{action} el grupo',
		estimated: 'estimado'
	},
	syncBanner: {
		savedCopy: 'Muestro la copia de las {time}',
		onReconnect: 'Los cambios de columna y prioridad se envían al reconectar.'
	},
	empty: {
		filteredTitle: 'Ninguna tarea coincide con los filtros',
		filteredBody: 'Los filtros se combinan: todos tienen que cumplirse. Quita uno para ampliar la búsqueda.',
		title: 'No hay tareas abiertas',
		body: 'Conecta un Project en Ajustes o crea una tarea local en Hoy.',
		clear: 'Quitar filtros',
		clearTip: 'Quitar todos los filtros y la búsqueda',
		create: 'Crear una tarea en Hoy',
		createTip: 'Ir a Hoy (Alt 1)'
	},
	row: {
		select: 'Seleccionar {title}',
		planDay: '+ día',
		planDayTip: 'Planificar para hoy (P)',
		unestimated: 'sin estimar',
		estimated: 'estimado',
		untracked: 'sin imputar',
		tracked: 'imputado',
		pauseTip: 'Pausar el cronómetro de esta tarea (Ctrl .)',
		startTip: 'Cronometrar esta tarea (Ctrl ↵)',
		pause: 'Pausar cronómetro',
		start: 'Iniciar cronómetro'
	},
	table: {
		title: 'Título',
		issue: 'Repo · nº',
		column: 'Columna',
		priority: 'Prioridad',
		estimate: 'Estimado',
		tracked: 'Imputado',
		pr: 'PR',
		due: 'Límite',
		sortTip: 'Ordenar por {name}; otro clic invierte el orden'
	},
	roadmap: {
		task: 'Tarea',
		week: 'sem. {date}',
		emptyTitle: 'Ninguna tarea tiene fecha límite',
		emptyBody: 'El roadmap muestra las tareas con fecha límite por semanas. Arrastra una desde «Sin fecha límite» a su semana o ponla en el detalle.',
		dueTip: '{title} · vence {date}',
		undated: 'Sin fecha límite',
		undatedToggle: 'Plegar o desplegar «Sin fecha límite»',
		undatedToggleTip: 'Plegar o desplegar',
		undatedHint: 'Arrástralas a una semana para darles fecha',
		dragTip: 'Arrastra «{title}» a una semana para darle fecha límite'
	},
	shortcuts: {
		move: 'moverse',
		detail: 'detalle',
		select: 'seleccionar',
		planToday: 'planificar hoy',
		timer: 'cronómetro',
		density: 'densidad',
		search: 'buscar'
	},
	selection: {
		count: '{count} {count|seleccionada|seleccionadas}',
		moveTo: 'Mover a columna',
		movePlaceholder: 'Mover a…',
		moved: '{count} {count|tarea movida|tareas movidas}',
		plan: 'Planificar hoy',
		planTip: 'Planificar para hoy las tareas seleccionadas',
		planned: '{count} {count|tarea planificada|tareas planificadas} hoy',
		complete: 'Completar',
		completeTip: 'Marcar como hechas las tareas seleccionadas (se puede deshacer)',
		clear: 'Quitar selección (Esc)',
		clearTip: 'Quitar la selección (Esc)'
	}
} as const;
