/** The app shell and what every screen shares: sidebar, top bar, palette, shortcuts help, toasts, timer, idle prompt, tray and error messages. */
export const shell = {
	appName: 'Nexus',
	/** Reference shown for a task that has no GitHub issue. */
	localReference: 'local',
	sidebar: {
		expand: 'Expandir barra lateral (Ctrl B)',
		collapse: 'Colapsar barra lateral (Ctrl B)',
		toggleTip: 'Ocultar o mostrar la barra lateral (Ctrl B)',
		searchTip: 'Buscar tareas o ejecutar comandos (Ctrl K)',
		searchAria: 'Buscar o ejecutar (Ctrl K)',
		search: 'Buscar o ejecutar…',
		accountConnected: 'GitHub conectado',
		accountDisconnected: 'GitHub sin conectar'
	},
	nav: {
		today: 'Hoy',
		todayTip: 'Hoy (Alt 1)',
		week: 'Semana',
		weekTip: 'Planificar la semana o el sprint (Alt 6)',
		inbox: 'Bandeja',
		inboxTip: 'Bandeja (Alt 2)',
		github: 'Inbox',
		githubTip: 'Inbox de GitHub: lo que te piden, tus PRs y lo que sigues (Alt 4)',
		githubCountsTip: (urgent: number, unread: number) => `Inbox · ${urgent} ${urgent === 1 ? 'urgente' : 'urgentes'} · ${unread} sin leer (Alt 4)`,
		githubUrgentAria: 'Inbox, {count} {count|urgente|urgentes}',
		githubGroupTip: 'Ver solo «{title}» ({number})',
		unestimated: 'Sin estimar',
		unestimatedTip: 'Estimar tus tareas sin estimación (Alt 5)',
		unestimatedCountTip: '{count} {count|tarea tuya|tareas tuyas} sin estimar: no {count|cuenta|cuentan} en la capacidad del día (Alt 5)',
		projects: 'Projects',
		kanban: 'Kanban',
		kanbanTip: 'Kanban (Alt 3)',
		projectTip: 'Kanban de {owner} · {title}',
		savedSearches: 'Búsquedas guardadas',
		newSearch: 'Nueva búsqueda guardada',
		newSearchTip: 'Nueva búsqueda guardada (en Ajustes)',
		savedSearchTip: 'Búsqueda guardada «{name}»: {query}',
		savedViews: 'Vistas guardadas',
		savedViewTip: 'Vista guardada «{name}»',
		deleteViewTip: 'Borrar esta vista guardada (las tareas no se tocan)',
		deleteViewAria: 'Borrar la vista {name}',
		viewDeleted: 'Vista «{name}» borrada',
		settings: 'Ajustes',
		settingsTip: 'Ajustes (Ctrl ,)'
	},
	update: {
		notice: 'Nueva versión',
		noticeTip: 'Nexus {version} está disponible: ver las novedades y actualizar',
		title: 'Nexus {version} está disponible',
		noNotes: 'Esta versión no trae notas.',
		how: 'Nexus descarga el instalador, comprueba que es el que publicó GitHub y lo instala. El sistema te pedirá permiso. Tus datos se conservan.',
		manual: 'Esta instalación no se puede actualizar desde la app: descarga el archivo desde la página de la versión.',
		install: 'Descargar e instalar',
		installTip: 'Descargar esta versión e instalarla',
		downloading: 'Descargando…',
		installing: 'Instalando… Si el sistema te pide la contraseña, escríbela para continuar.',
		percent: '{percent} %',
		progressLabel: 'Progreso de la actualización',
		installed: 'La nueva versión está instalada. Sal de Nexus y vuelve a abrirlo: hasta entonces sigue en marcha la anterior, aunque cierres la ventana.',
		opened: 'El instalador está abierto. Cuando termine, sal de Nexus y vuelve a abrirlo: hasta entonces sigue en marcha la versión anterior, aunque cierres la ventana.',
		quit: 'Salir de Nexus',
		quitTip: 'Parar el cronómetro si procede, sincronizar y salir del todo',
		page: 'Ver en GitHub',
		pageTip: 'Abrir la página de esta versión en GitHub, en el navegador',
		close: 'Cerrar',
		closeTip: 'Cerrar (Esc). El aviso se queda en la barra lateral'
	},
	crumb: {
		today: 'Hoy',
		week: 'Semana',
		inbox: 'Bandeja',
		projects: 'Projects',
		kanban: 'Kanban',
		github: 'Inbox',
		savedSearches: 'Búsquedas guardadas',
		settings: 'Ajustes',
		task: 'Tarea'
	},
	sync: {
		running: 'Sincronizando…'
	},
	palette: {
		aria: 'Command Palette',
		tabsAria: 'Tipo de resultado',
		tabs: {
			all: 'Todo',
			tasks: 'Tareas',
			actions: 'Acciones',
			nav: 'Ir a'
		},
		tabTip: 'Ver {what} (Tab cambia de pestaña)',
		allResults: 'todos los resultados',
		commands: {
			goToday: 'Ir a Hoy',
			goWeek: 'Ir a Semana',
			goInbox: 'Ir a Bandeja',
			goKanban: 'Ir a Kanban',
			goGitHub: 'Ir a Inbox de GitHub',
			goEstimate: 'Ir a Sin estimar',
			goSettings: 'Ir a Ajustes',
			lightTheme: 'Cambiar a tema claro',
			darkTheme: 'Cambiar a tema oscuro',
			sync: 'Sincronizar con GitHub',
			resumeTimer: 'Reanudar cronómetro',
			pauseTimer: 'Pausar cronómetro',
			help: 'Atajos de teclado',
			create: 'Crear tarea «{title}»'
		},
		actions: {
			open: 'Abrir en el panel',
			timer: 'Cronometrar',
			plan: 'Planificar para hoy',
			move: 'Mover a columna…',
			assign: 'Asignar a…',
			github: 'Abrir en GitHub',
			estimate: 'Estimar…'
		},
		assignHint: {
			remove: 'quitar',
			add: 'asignar'
		},
		estimateNone: 'Sin estimar',
		estimateTyped: '{minutes} minutos ({duration})',
		modes: {
			move: 'Mover a columna',
			assign: 'Asignar a',
			estimate: 'Estimar'
		},
		sections: {
			openTasks: 'Tareas abiertas',
			tasks: 'Tareas · {count}',
			actionsOn: 'Acciones sobre «{title}»',
			nav: 'Ir a',
			commands: 'Comandos'
		},
		placeholder: {
			root: 'Busca tareas (#42, repo:acme/api, status:"In Progress") o escribe una acción…',
			estimate: 'Minutos, o elige una opción…',
			filter: 'Filtrar…'
		},
		searching: 'Buscando…',
		noResults: 'Sin coincidencias para «{query}»',
		empty: 'Nada que elegir aquí.',
		tips: {
			title: 'Prueba con',
			goTo: '«Ir a…» Hoy, Bandeja, Kanban, Inbox o Ajustes',
			syntax: '#número para saltar a una issue, repo:owner/nombre o status:"In Progress"'
		},
		preview: {
			estimated: 'Estimado',
			now: 'Ahora',
			tracking: 'cronometrando'
		},
		footer: {
			navigate: 'navegar',
			open: 'abrir',
			apply: 'aplicar',
			timer: 'cronometrar',
			plan: 'planificar hoy',
			filter: 'filtrar por tipo',
			close: 'cerrar',
			back: 'volver'
		}
	},
	shortcutsHelp: {
		title: 'Atajos de teclado',
		closeTip: 'Cerrar la ayuda (Esc)',
		note: 'Las teclas sueltas no cuentan mientras escribes en un campo.',
		onlyThisTip: 'Ver solo los atajos de esta pantalla',
		allTip: 'Ver también los atajos del resto de pantallas',
		hideOthers: 'Ocultar los de otras pantallas',
		showOthers: 'Ver los de otras pantallas ({count})'
	},
	shortcuts: {
		global: {
			title: 'En cualquier pantalla',
			palette: 'Command Palette',
			today: 'Ir a Hoy',
			inbox: 'Ir a la Bandeja',
			kanban: 'Ir al Kanban',
			github: 'Ir al Inbox de GitHub',
			estimate: 'Ir a «Sin estimar»',
			week: 'Ir a la semana',
			settings: 'Ajustes',
			timer: 'Pausar o reanudar el cronómetro',
			sidebar: 'Ocultar o mostrar la barra lateral',
			undo: 'Deshacer la última acción',
			help: 'Esta ayuda'
		},
		today: {
			title: 'Hoy',
			next: 'Siguiente tarea (también ↓)',
			previous: 'Tarea anterior (también ↑)',
			open: 'Abrir el detalle',
			timer: 'Cronometrar la seleccionada',
			log: 'Imputar tiempo (1 +15 min · 2 +30 min · 3 +1 h · T otra)',
			day: 'Día anterior (→ siguiente)',
			retry: 'Reintentar la sincronización si falló',
			complete: 'Completar o reabrir',
			plan: 'Planificar o quitar del día',
			estimate: 'Estimar',
			github: 'Abrir la issue en GitHub',
			capacity: 'Editar la capacidad del día',
			reorder: 'Subir en el plan (Alt+↓ baja)',
			density: 'Alternar densidad compacta / cómoda'
		},
		week: {
			title: 'Semana',
			next: 'Tarjeta siguiente (K, anterior)',
			move: 'Pasar la tarjeta al día siguiente (←, al anterior)',
			weekday: 'Planificarla el lunes (2 martes… 7 domingo)',
			remove: 'Quitarla de su día',
			open: 'Abrir el detalle',
			timer: 'Cronometrar o pausar',
			complete: 'Completar o reabrir',
			period: 'Periodo siguiente (←, anterior)',
			kinds: 'Ver la semana (S, el sprint)',
			today: 'Volver a hoy',
			search: 'Buscar entre las tareas sin planificar'
		},
		inbox: {
			title: 'Bandeja',
			next: 'Siguiente (K, anterior)',
			open: 'Abrir en el drawer',
			github: 'Abrir la issue en GitHub',
			select: 'Seleccionar para acciones en lote',
			search: 'Buscar',
			views: 'Lista (V T tabla, V R roadmap, V K Kanban)',
			density: 'Alternar densidad compacta / cómoda',
			clearSelection: 'Quitar la selección'
		},
		github: {
			title: 'Inbox de GitHub',
			next: 'Siguiente (K, anterior)',
			open: 'Abrir el detalle',
			github: 'Abrir en GitHub',
			done: 'Marcar como hecho (Shift+E, su repositorio; Alt+E, todo el grupo)',
			snooze: 'Posponer (1 tarde · 2 mañana · 3 semana · 4 elegir)',
			mute: 'Silenciar el hilo',
			read: 'Marcar como leído o no leído (Shift+U, su repositorio; Alt+U, todo el grupo)',
			plan: 'Planificar hoy (en una PR, la issue que cierra)',
			issue: 'Abrir la issue que cierra la PR',
			timer: 'Cronometrar (si ya es tarea)',
			group: 'Filtrar por grupo (2, 3, 4; otra vez, todos)',
			layout: 'Agrupada (V L, lista densa)',
			search: 'Buscar',
			reply: 'Actualizar el Inbox (con el detalle abierto, responder)',
			close: 'Cerrar el detalle'
		},
		estimate: {
			title: 'Sin estimar',
			next: 'Siguiente tarea (K, anterior)',
			preset: 'Primera estimación de un clic (2, 3… las siguientes)',
			other: 'Escribir otra cantidad (1h30, 45m)',
			skip: 'Omitir la tarea y pasar a la siguiente',
			open: 'Abrir el detalle'
		},
		kanban: {
			title: 'Kanban',
			move: 'Mover la tarjeta con foco a la columna anterior (Alt → siguiente)',
			open: 'Abrir la tarjeta',
			timer: 'Cronometrar la tarjeta',
			plan: 'Planificar la tarjeta para hoy',
			columns: 'Columnas siguientes o desplegar la plegada (Shift ← anteriores)',
			github: 'Abrir la issue en GitHub'
		},
		detail: {
			title: 'Detalle de una tarea',
			next: 'Tarea siguiente (K, anterior)',
			scroll: 'Bajar por el detalle (↑, subir; Av Pág y Re Pág, una pantalla; Inicio y Fin)',
			timer: 'Cronometrar o pausar (también Ctrl+↵)',
			deepWork: 'Deep Work: solo esta tarea, con cuenta atrás',
			copy: 'Copiar la descripción en markdown',
			plan: 'Añadir al plan de hoy',
			log: 'Imputar tiempo a mano',
			complete: 'Completar o reabrir',
			github: 'Abrir la issue en GitHub',
			fullScreen: 'Pantalla completa',
			close: 'Cerrar (a pantalla completa, F o Esc vuelve al panel)'
		},
		settings: {
			title: 'Ajustes',
			sections: 'Apariencia (2 Preferencias, 3 Cuenta, 4 Projects, 5 Inbox, 6 Datos)'
		},
		palette: {
			title: 'Command Palette',
			open: 'Abrir la tarea o elegir',
			timer: 'Cronometrar la tarea',
			plan: 'Planificarla para hoy',
			create: 'Crear una tarea con lo escrito',
			filter: 'Filtrar por tipo: todo, tareas, acciones o pantallas',
			back: 'Volver atrás o cerrar'
		}
	},
	toasts: {
		undo: 'Deshacer',
		undoTip: 'Deshacer la acción (Ctrl Z)',
		closeTip: 'Cerrar el aviso',
		closeAria: 'Cerrar aviso'
	},
	undo: {
		moved: 'Movida a {column}',
		unplanned: 'Quitada del plan',
		completed: 'Tarea completada',
		completedTitle: 'Completada «{title}»',
		blockDeleted: 'Bloque borrado',
		completedMany: '{count} {count|tarea completada|tareas completadas}'
	},
	timer: {
		openTaskTip: 'Abrir la tarea cronometrada',
		pauseAria: 'Pausar cronómetro (Ctrl .)',
		pauseTip: 'Pausar: cierra el bloque de tiempo en curso (Ctrl .)',
		resumeTip: 'Reanudar: abre otro bloque en la última tarea cronometrada (Ctrl .)',
		startTip: 'Iniciar el cronómetro de la tarea abierta (Ctrl .)',
		resume: 'Reanudar',
		start: 'Iniciar esta'
	},
	idle: {
		/** Split around the minutes: «Has estado <minutes> sin actividad». */
		titleBefore: 'Has estado',
		titleAfter: 'sin actividad',
		/** Split around the times: «De <from> a <to>. ¿Qué hacías?». */
		from: 'De',
		to: 'a',
		question: '. ¿Qué hacías?',
		keepTip: 'El rato cuenta en la tarea del cronómetro (Esc)',
		keep: 'Seguía con «{title}»',
		keepHint: 'El rato cuenta en el cronómetro',
		breakTip: 'El rato no cuenta: se descuenta del cronómetro',
		break: 'Fue un descanso',
		breakHintRunning: 'Se descuenta del cronómetro',
		breakHintStopped: 'No se imputa a nada',
		assignTitle: 'Imputarlo a una tarea',
		searchPlaceholder: 'Buscar: #número o título',
		searchAria: 'Buscar tarea',
		taskTip: 'Imputar el rato a esta tarea como un bloque manual',
		emptyPlan: 'No hay tareas en el plan de hoy: busca una.',
		noMatch: 'Ninguna tarea abierta coincide.'
	},
	tray: {
		pause: 'Pausar',
		/** Rust replaces `{title}` with the running task's title, shortened. */
		complete: 'Completar «{title}»',
		stopped: 'Sin cronómetro en marcha',
		resume: 'Reanudar la última tarea',
		plan: 'Plan de hoy',
		open: 'Abrir Nexus',
		quit: 'Salir',
		inbox: (n: number) => `Inbox: ${n} ${n === 1 ? 'urgente' : 'urgentes'}`
	},
	age: {
		now: 'ahora',
		minutes: '{count} min',
		hours: '{count} h',
		days: '{count} d'
	},
	errors: {
		validation: 'Dato no válido: {detail}',
		githubAuth: 'GitHub ha rechazado el token. Comprueba que no haya caducado y que tenga los permisos read:project y repo.',
		githubNotConnected: 'Conecta tu cuenta de GitHub en Ajustes.',
		githubRateLimit: 'GitHub ha limitado las peticiones. Vuelve a intentarlo a partir de las {time}.',
		network: 'No se puede conectar con GitHub. Revisa tu conexión a internet.',
		githubForbidden:
			'El token no tiene permiso para leer esto en GitHub. Con un token clásico necesita read:project y repo; con uno de grano fino, acceso a la organización y su permiso «Projects».',
		githubUnavailable: 'GitHub no ha podido responder a tiempo (lo ha intentado varias veces). Vuelve a sincronizar en un rato.',
		githubUnexpected: 'GitHub ha respondido algo inesperado: {detail}',
		projectAlreadyConfigured: 'Ese Project ya está configurado. Quítalo antes si quieres cambiar su mapeo.',
		notFound: 'No se encuentra: puede que se haya borrado o que el token ya no tenga acceso.',
		taskNotLinked: 'Es una tarea local: no tiene issue en GitHub.',
		browserOpen: 'No se ha podido abrir el navegador: {detail}',
		storage: 'No se ha podido guardar en este equipo: {detail}',
		updateRejected: 'El instalador descargado no coincide con el que publicó GitHub, así que no se ha instalado. Vuelve a intentarlo o descárgalo desde la página de la versión.',
		updateFailed: 'No se ha podido instalar: {detail}'
	}
} as const;
