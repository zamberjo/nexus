/** Task detail (drawer and full screen) and the date and estimate pickers it uses. */
export const detail = {
	notFound: 'Esta tarea no existe o se ha quitado de Nexus.',
	header: {
		openOnGitHub: 'Abrir en GitHub',
		openOnGitHubTip: 'Abrir la issue en el navegador (O)'
	},
	sync: {
		lead: 'No se pudo actualizar #{number} desde GitHub: ',
		savedCopy: 'Ves la copia de las {time}',
		onReconnect: 'Tus cambios se enviarán al reconectar.'
	},
	actions: {
		pause: 'Pausar',
		pauseTip: 'Pausar: cierra el bloque de tiempo en curso (Ctrl ↵)',
		track: 'Cronometrar',
		trackTip: 'Cronometrar: abre un bloque de tiempo en esta tarea y para el cronómetro que hubiera (Ctrl ↵)',
		planToday: 'Para hoy',
		planTodayTip: 'Añadir la tarea al plan de hoy (P)',
		plannedToday: '«{title}» en el plan de hoy'
	},
	props: {
		column: 'Columna',
		priority: 'Prioridad',
		estimate: 'Estimación',
		dueDate: 'Fecha límite',
		assignees: 'Asignada a',
		labels: 'Labels'
	},
	prs: {
		title: 'Pull requests',
		link: 'Vincular PR',
		linkTip: 'Elegir una de tus PRs recientes sin vincular (de cualquier repo) para vincularla a esta issue: aparece en «Development» y la cierra al mergear',
		recent: 'PRs recientes',
		loading: 'Buscando tus PRs recientes…',
		linkOneTip: 'Vincular {pr} a esta issue',
		noRecent: 'No tienes PRs recientes sin vincular a una issue.',
		showAll: 'Mostrar todos ({count})',
		showAllTip: 'Ver también tus PRs que ya cierran otra issue',
		linkedElsewhere: 'ya vinculada',
		empty: 'Sin PRs vinculadas.',
		linked: '{pr} vinculada: aparece en «Development» de la issue'
	},
	description: {
		title: 'Descripción',
		copy: 'Copiar markdown',
		copyTip: 'Copiar la descripción en markdown, tal cual está escrita en GitHub',
		copied: 'Markdown de la descripción copiado',
		loadFailed: 'No se ha podido cargar de GitHub: {reason}',
		retryTip: 'Volver a pedir la descripción y los comentarios a GitHub',
		empty: 'Sin descripción.',
		showAll: 'Mostrar todo',
		showAllTip: 'Enseñar la descripción entera',
		showLess: 'Mostrar menos',
		showLessTip: 'Recortar la descripción'
	},
	comments: {
		title: 'Comentarios',
		onlyRecent: 'Se ven los {count} más recientes; el resto, en GitHub.',
		someone: 'alguien',
		copyLabel: 'Copiar el comentario en markdown',
		copyTip: 'Copiar este comentario en markdown',
		copied: 'Markdown del comentario copiado',
		empty: 'Sin comentarios.',
		placeholder: 'Escribe un comentario… (Markdown)',
		inputLabel: 'Comentario',
		send: 'Comentar',
		sendTip: 'Publicar el comentario en la issue de GitHub (Ctrl ↵)',
		offline: 'No se pudo publicar: sin conexión. El texto sigue aquí.',
		failed: 'No se pudo publicar: {reason}'
	},
	copyFailed: 'No se pudo copiar al portapapeles',
	time: {
		title: 'Tiempo',
		total: 'Tiempo total',
		history: 'Histórico',
		blocks: (n: number) => (n === 1 ? '1 bloque' : `${n} bloques`),
		log: 'Imputar',
		logShowTip: 'Imputar tiempo a mano: una duración (45, 1h30) o un bloque con horas exactas (I)',
		logHideTip: 'Ocultar los formularios para imputar tiempo (I)',
		running: 'Cronometrando',
		inThisBlock: 'en este bloque',
		vsEstimate: '{percent}% de {estimate} estimadas',
		over: ' · {over} de más',
		quickTip: 'Imputar {duration} que terminan ahora',
		logged: '{duration} imputados a «{title}»'
	},
	quickLog: {
		title: 'Imputar',
		presetTip: 'Poner {duration}; luego «Imputar» lo guarda',
		durationLabel: 'Tiempo a imputar',
		day: 'Día',
		add: 'Imputar',
		addTip: 'Guarda un bloque con ese tiempo: hoy termina ahora; otro día empieza donde acaba lo ya imputado ese día (o a las 09:00)',
		durationInvalid: 'escribe cuánto tiempo, p. ej. 45, 1h o 1h30'
	},
	block: {
		exactHours: 'Con horas exactas',
		day: 'Día del bloque',
		startLabel: 'Hora de inicio del bloque',
		endLabel: 'Hora de fin del bloque',
		notePlaceholder: 'nota',
		noteLabel: 'Nota del bloque',
		add: 'Añadir',
		addTip: 'Añadir este bloque al tiempo imputado de la tarea',
		rangeInvalid: 'indica la hora de inicio y de fin, p. ej. 9:00 y 10:30'
	},
	history: {
		today: 'Hoy',
		yesterday: 'Ayer',
		running: 'en marcha',
		sourceTimer: 'cronómetro',
		sourceManual: 'manual',
		startLabel: 'Hora de inicio',
		endLabel: 'Hora de fin',
		noteLabel: 'Nota',
		save: 'Guardar',
		saveTip: 'Guardar el bloque corregido',
		cancelTip: 'Descartar los cambios del bloque',
		edit: 'Corregir',
		editTip: 'Corregir el día, las horas o la nota de este bloque',
		delete: 'Borrar',
		deleteTip: 'Borrar este bloque de tiempo (se puede deshacer)',
		empty: 'Sin tiempo imputado. Cronometra o usa +15m, +30m…'
	},
	footer: {
		editedNow: 'Editada ahora mismo',
		editedAgo: 'Última edición hace {age}',
		complete: 'Completar',
		completeTip: 'Marca la tarea como hecha: sale de Pendientes, queda tachada en el plan y se para su cronómetro. No cierra la issue en GitHub (X)',
		reopen: 'Reabrir',
		reopenTip: 'Reabrir: la tarea vuelve a Pendientes (X)'
	},
	drawer: {
		label: 'Detalle de la tarea',
		position: '{position} de {total}',
		prevLabel: 'Tarea anterior (K)',
		prevTip: 'Tarea anterior de la lista (K)',
		nextLabel: 'Tarea siguiente (J)',
		nextTip: 'Tarea siguiente de la lista (J)',
		expandLabel: 'Pantalla completa (F)',
		expandTip: 'Abrir el detalle a pantalla completa (F)',
		closeLabel: 'Cerrar (Esc)',
		closeTip: 'Cerrar el detalle (Esc)',
		hintOther: 'otra tarea',
		hintFull: 'pantalla completa',
		hintClose: 'cerrar',
		hintUndo: 'deshacer'
	},
	fullScreen: {
		back: 'Volver',
		backTip: 'Salir de la pantalla completa y volver a donde estabas (Esc)',
		collapseLabel: 'Volver al panel (F)',
		collapseTip: 'Volver al panel o a la pantalla de antes (F)'
	},
	datePicker: {
		day: 'Día',
		noDate: 'Sin fecha',
		today: 'Hoy',
		yesterday: 'Ayer',
		prevDay: 'Día anterior',
		nextDay: 'Día siguiente',
		openTip: 'Elegir el día en un calendario',
		calendarLabel: 'Elegir día',
		prevMonth: 'Mes anterior',
		nextMonth: 'Mes siguiente',
		/** Monday-first weekday initials, comma separated. */
		weekdays: 'L,M,X,J,V,S,D',
		clear: 'Quitar',
		clearTip: 'Quitar la fecha',
		pickToday: 'Hoy',
		pickTodayTip: 'Elegir hoy'
	},
	estimatePicker: {
		label: 'Estimación: {value}',
		tip: 'Cambiar la estimación (e)',
		popoverLabel: 'Elegir estimación',
		presetTip: 'Estimar en {duration} (las píldoras se cambian en Ajustes)',
		hours: 'Horas',
		hoursUnit: 'h',
		minutes: 'Minutos',
		minutesUnit: 'm',
		apply: 'Poner',
		applyTip: 'Poner la estimación con las horas y los minutos escritos',
		clear: 'Sin estimar',
		clearTip: 'Dejar la tarea sin estimar: no cuenta en la capacidad del día'
	}
} as const;
