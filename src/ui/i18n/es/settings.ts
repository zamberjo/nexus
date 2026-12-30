/** Settings screens: the six subpages under /settings/<section>. */
export const settings = {
	title: 'Ajustes',
	saved: 'Guardado',
	sections: {
		appearance: { title: 'Apariencia', subtitle: 'Idioma, tema y densidad de las listas.' },
		preferences: { title: 'Preferencias', subtitle: 'Estimación, cronómetro e inactividad.' },
		account: { title: 'Cuenta de GitHub', subtitle: 'Con qué cuenta lee Nexus tus Projects.' },
		projects: { title: 'Projects', subtitle: 'Los Projects de GitHub que sigue Nexus.' },
		inbox: { title: 'Inbox de GitHub', subtitle: 'Qué repos sigues y tus búsquedas guardadas.' },
		data: { title: 'Datos', subtitle: 'Todo vive en tu equipo (local-first).' }
	},
	nav: {
		label: 'Secciones de Ajustes',
		sectionTip: '{title}: {subtitle} ({key})',
		shortcuts: 'Atajos de teclado',
		shortcutsTip: 'Ver todos los atajos de teclado (?)'
	},
	unknownSection: 'Esa sección de Ajustes no existe.',
	needsAccount: {
		title: 'Sin cuenta de GitHub',
		text: 'Conecta tu cuenta de GitHub para {what}. Mientras tanto puedes usar tareas locales.',
		connect: 'Conectar GitHub',
		connectTip: 'Ir a «Cuenta de GitHub» para pegar un token (3)',
		forProjects: 'elegir los Projects cuyas tareas quieres ver en Nexus',
		forInbox: 'ver tu Inbox, seguir repos y guardar búsquedas'
	},
	language: {
		title: 'Idioma',
		help: 'La ventana se recarga al cambiarlo. El cronómetro no se para.',
		system: 'El del sistema ({language})'
	},
	theme: {
		title: 'Tema',
		help: '«Sistema» sigue el tema claro u oscuro del sistema operativo.',
		system: { label: 'Sistema', hint: 'Cambia con el escritorio', tip: 'Seguir el tema claro u oscuro del sistema' },
		light: { label: 'Claro', hint: 'Fondo cálido, texto oscuro', tip: 'Usar siempre el tema claro' },
		dark: { label: 'Oscuro', hint: 'Menos brillo de noche', tip: 'Usar siempre el tema oscuro' }
	},
	density: {
		title: 'Densidad de las listas',
		help: 'Afecta a Hoy, la Bandeja y el Inbox. También puedes cambiarla desde la propia vista.',
		compact: {
			name: 'Compacta',
			text: 'Una línea por tarea. Cabe más en pantalla: ideal para repasar y reordenar.',
			data: 'fila 44 px · ~17 tareas visibles'
		},
		comfortable: {
			name: 'Cómoda',
			text: 'Dos líneas con repo, etiquetas, PR y checks. Estimación y tiempo con más peso.',
			data: 'fila 64 px · ~12 tareas visibles'
		},
		cardTip: 'Usar la densidad {density} en todas las listas',
		perView: 'Recordar la densidad por vista',
		perViewHelp: 'Hoy, Bandeja e Inbox pueden tener cada una la suya.',
		perViewOffTip: 'Dejar de recordar la densidad de cada lista: todas usarán la elegida arriba',
		perViewOnTip: 'Que cada lista recuerde su densidad al cambiarla desde ella',
		reset: 'Restablecer',
		resetTip: 'Olvidar la densidad de cada lista y usar en todas la elegida arriba',
		shortcut: 'Atajo para alternar en cualquier lista'
	},
	preferences: {
		estimate: {
			title: 'Estimación',
			helpBefore: 'Las estimaciones que se eligen con un clic en las tareas y en la paleta. Separa con comas: ',
			helpExample: '1h, 2h, 4h',
			helpOr: ' o ',
			helpExample2: '90m',
			helpAfter: '.',
			presetsLabel: 'Estimaciones de un clic',
			invalid: (wrong: readonly string[]) => `No se entiende «${wrong.join('», «')}». Usa horas o minutos: 1h, 90m, 1h30.`
		},
		timer: {
			title: 'Cronómetro',
			stopOnClose: 'Parar el cronómetro al salir de Nexus',
			stopOnCloseHelp:
				'Con el icono en la bandeja del sistema, cerrar la ventana solo la esconde: se sale con «Salir» en su menú. Si lo desactivas, el tiempo sigue contando con la app cerrada hasta que lo pares.',
			idle: 'Al volver tras un rato sin ratón ni teclado, preguntar qué hacía',
			idleFrom: 'a partir de',
			idleMinutes: 'minutos',
			idleMinutesLabel: 'Minutos sin actividad',
			idleHelp: 'Puedes dejarlo en el cronómetro, descontarlo como descanso o imputarlo a otra tarea.',
			idleUnavailable:
				'Este escritorio no informa de la inactividad (se lee de GNOME o del ScreenSaver de freedesktop): no se preguntará.'
		}
	},
	scope: {
		title: 'Qué traer de GitHub',
		help: 'Las issues, PRs y notificaciones de estas organizaciones, personas o repositorios, y nada más. Se guarda solo en este equipo: en otro puedes elegir distinto.',
		everything: 'Todo lo que ve tu token.',
		placeholder: 'organización u owner/repo',
		label: 'Organización, persona o repositorio',
		add: 'Añadir',
		addTip: 'Añadirlo a la lista; no cambia nada hasta guardar',
		suggestionTip: 'Añadir {owner} a la lista',
		remove: 'Quitar {entry}',
		invalid: '«{entry}» no parece una organización, una persona ni un repositorio (owner/repo).',
		consequence: 'Las tareas que queden fuera desaparecen de Nexus con su tiempo guardado, y vuelven si las incluyes otra vez. Tus búsquedas guardadas no se limitan.',
		save: 'Guardar',
		saveTip: 'Aplicarlo y volver a sincronizar',
		outside: 'fuera de lo que traes',
		outsideTip: 'No llega nada de este repo: no está en «Qué traer de GitHub» (Cuenta de GitHub)'
	},
	account: {
		connection: 'Conexión',
		connectedAs: 'Conectado como ',
		tokenStored: 'Con un token personal guardado en el llavero del sistema.',
		disconnect: 'Desconectar',
		disconnectTip: 'Desconectar la cuenta: borra el token del llavero. Las tareas importadas se quedan',
		manageProjects: 'Gestionar los Projects',
		manageProjectsTip: 'Elegir los Projects de GitHub que sigue Nexus (4)',
		pasteToken: 'Pega un token personal de GitHub. Se guarda en el llavero del sistema, nunca en la base de datos de Nexus.',
		tokenPlaceholder: 'ghp_…',
		connect: 'Conectar',
		connecting: 'Conectando…',
		connectTip: 'Comprobar el token con GitHub y guardarlo en el llavero del sistema'
	},
	projects: {
		title: 'Projects seguidos',
		help: 'Nexus sincroniza sus issues y sube el tiempo imputado al campo que elijas.',
		add: 'Añadir Project',
		addTip: 'Elegir un Project de GitHub para importar sus issues como tareas: elegir, mapear campos y filtrar',
		emptyTitle: 'Sin Projects',
		emptyText:
			'Todavía no sigues ningún Project v2. Añade uno y sus issues llegarán como tareas; mientras tanto puedes usar tareas locales.',
		meta: 'Projects v2 · {count} {count|columna|columnas}',
		sync: 'Sincronizar',
		syncTip: 'Descargar ahora las issues del Project y subir la columna, la estimación y el tiempo cambiados en Nexus',
		remove: 'Quitar',
		removeTip: 'Dejar de seguir este Project en Nexus; en GitHub no cambia nada',
		columns: 'Columnas: ',
		timeField: 'Tiempo imputado: {value}',
		timeNotSynced: 'no se sincroniza',
		timeSyncedIn: 'se sincroniza en {unit}',
		hours: 'horas',
		minutes: 'minutos',
		neverSynced: 'Nunca sincronizado',
		lastSynced: 'Última sincronización: {when}',
		syncResult: (r: { created: number; updated: number; removed: number; skipped: number; pushed: number }) =>
			`${r.created} ${r.created === 1 ? 'nueva' : 'nuevas'} · ${r.updated} ${r.updated === 1 ? 'actualizada' : 'actualizadas'} · ${r.removed} ${r.removed === 1 ? 'quitada' : 'quitadas'} · ${r.skipped} fuera del filtro${r.pushed === 0 ? '' : ` · tiempo subido en ${r.pushed}`}`,
		filterAssignedToMe: 'asignadas a mí',
		filterAnyone: 'de cualquiera',
		filterSummary: 'Importa las {who}',
		filterSummaryExcept: 'Importa las {who}, salvo en {columns}',
		saveFilter: 'Guardar filtro',
		saveFilterTip: 'Guardar qué issues se importan de este Project',
		cancelFilterTip: 'Descartar los cambios del filtro',
		editFilter: 'cambiar',
		editFilterTip: 'Cambiar qué issues se importan: solo las asignadas a ti y qué columnas se excluyen',
		form: {
			threeSteps: 'Tres pasos: elegir, mapear campos y filtrar.',
			stepsLabel: 'Pasos',
			steps: { choose: 'Elegir Project', map: 'Mapear campos', filter: 'Filtro' },
			chooseLegend: '1 · Elige un Project',
			project: 'Project',
			choosePlaceholder: 'Elige un Project…',
			byUrl: '¿No está en la lista? Pega su URL',
			urlPlaceholder: 'https://github.com/orgs/…/projects/14',
			find: 'Buscar',
			findTip: 'Buscar el Project por su URL de GitHub',
			inaccessibleBefore: 'El token no puede leer los Projects de {owners}. Con un token clásico hace falta el permiso ',
			inaccessibleMiddle: ' (y ',
			inaccessibleAfter: ' para escribir); con uno de grano fino, el permiso de organización «Projects» en cada organización.',
			mapLegend: '2 · Mapea los campos',
			statusField: 'Columnas del Kanban (campo single-select)',
			fieldWithOptions: '{name} ({count} {count|opción|opciones})',
			estimateField: 'Estimación (campo numérico)',
			timeSpentField: 'Tiempo imputado (campo numérico)',
			doNotSync: 'No sincronizar',
			unit: 'Unidad (estimación y tiempo)',
			filterLegend: '3 · Qué tareas entran',
			cancelTip: 'No añadir el Project (Esc)',
			saveTip: 'Empezar a seguir el Project con este mapeo de campos y este filtro'
		}
	},
	importFilter: {
		legend: 'Qué issues se importan como tareas',
		onlyMine: 'Solo las asignadas a mí',
		exclude: 'No importar las que estén en:'
	},
	workflow: {
		title: 'Flujo de trabajo',
		onStart: 'Al iniciar el cronómetro, pasar a',
		onComplete: 'Al completar, pasar a',
		onReopen: 'Al reabrir, volver a',
		doNotMove: 'No mover',
		priorityFrom: 'Prioridad de las issues desde',
		noPriorityField: 'No usar (prioridad solo en Nexus)',
		currentField: 'campo actual',
		priorityOptionTip: '{name}: {level} (por su orden en GitHub)',
		levels: { urgent: 'la más prioritaria', high: 'alta', medium: 'media', low: 'baja' },
		rounding: 'Tiempo en GitHub: redondear a',
		minDelta: 'y no subir cambios de menos de',
		minutes: '{count} min',
		alwaysPush: 'nada (subir siempre)',
		help: 'Planificar una tarea no la mueve. Los cambios de columna y el tiempo se suben al pausar, al completar y al cerrar la app (nunca con el cronómetro en marcha), y en cada sincronización si quedó algo pendiente.'
	},
	rules: {
		title: 'Reglas para proponer el plan',
		help: 'Qué tareas entran al pulsar «Proponer plan» y en qué orden. Las vencidas o arrastradas de otro día van siempre delante; dentro de una columna manda la prioridad.',
		noColumns: 'Añade un Project para ordenar sus columnas.',
		first: 'Primero',
		firstTip: 'Proponer estas antes que el resto, en el orden de la lista',
		normal: 'Normal',
		normalTip: 'Proponerlas después de las primeras',
		never: 'Nunca',
		neverTip: 'No proponer tareas de esta columna',
		up: 'Subir «{column}»',
		ruleOf: 'Regla de la columna {column}',
		unestimated: 'Proponer también tareas sin estimar',
		fallback: 'contándolas como',
		fallbackLabel: 'Duración que se supone a una tarea sin estimar',
		fallbackInvalid: 'Escribe una duración, como 30m, 1h o 1h30.'
	},
	blocks: {
		title: 'Bloques fijos',
		help: 'Tiempo que cada semana ya tienes ocupado (la daily, la comida). Se descuenta de la capacidad del día, y las propuestas de plan lo tienen en cuenta.',
		titlePlaceholder: 'Daily, comida…',
		titleLabel: 'Nombre del bloque',
		days: 'Días de la semana',
		from: 'Desde',
		to: 'Hasta',
		add: 'Añadir',
		addTip: 'Reservar este tiempo todas las semanas',
		remove: 'Quitar «{title}»',
		timeInvalid: 'Escribe la hora de inicio y la de fin (9:30, 1330). El fin tiene que ser posterior.',
		daysMissing: 'Elige al menos un día de la semana.',
		everyDay: 'todos los días',
		workingDays: 'de lunes a viernes'
	},
	inbox: {
		show: {
			title: 'Qué se muestra',
			hideOthersDrafts: 'Ocultar los borradores de otras personas',
			hideOthersDraftsHelp: 'Las PRs en borrador que no son tuyas no salen ni cuentan en el Inbox, y aparecen cuando se marcan como listas para revisar. Las tuyas se ven siempre.',
			notifyUrgent: 'Avisar en el escritorio de lo urgente',
			notifyUrgentHelp: 'Cuando alguien te mencione o te pida una review. Solo avisa de lo nuevo, y no mientras miras el Inbox.',
			notifyDescriptions: 'Avisar en el escritorio cuando cambie la descripción de una tarea',
			notifyDescriptionsHelp: 'Cuando otra persona edite la issue. La tarea queda marcada en las listas hasta que la abras.'
		},
		levels: {
			silent: { label: 'Silencio', tip: 'Solo si te mencionan o te piden review' },
			releases: { label: 'Releases', tip: 'Además, las releases publicadas' },
			prs: { label: 'PRs y releases', tip: 'Además, las PRs nuevas y fusionadas' },
			all: { label: 'Todo', tip: 'Además, las issues nuevas' }
		},
		follows: {
			title: 'Repositorios que sigues',
			help: 'Elige repos y cuánto ruido quieres de cada uno en el Inbox de GitHub.',
			levelLabel: 'Ruido de {repo}',
			levelTip: '{label}: {tip}',
			unfollow: 'Dejar de seguir {repo}',
			empty: 'No sigues ningún repo. Lo tuyo (menciones, reviews, tus PRs) llega igual.',
			repoPlaceholder: 'owner/repo',
			repoLabel: 'Repo a seguir',
			follow: 'Seguir',
			followTip: 'Seguir el repo con «PRs y releases»',
			alwaysArrive: 'Las menciones y reviews tuyas siempre llegan, sea cual sea el nivel.'
		},
		searches: {
			title: 'Búsquedas guardadas',
			help: 'Pega un filtro de GitHub y guárdalo como vista propia con nombre; sale en la barra lateral.',
			edit: 'Editar búsqueda {name}',
			remove: 'Quitar búsqueda {name}',
			new: 'Nueva búsqueda',
			editing: 'Editar búsqueda',
			queryPlaceholder: 'is:pr is:open review-requested:@me org:acme',
			queryLabel: 'Consulta de GitHub',
			namePlaceholder: 'Nombre',
			nameLabel: 'Nombre de la búsqueda',
			checking: 'Comprobando en GitHub…',
			validBefore: 'Filtro válido · ',
			validAfter: ' {count|resultado|resultados} ahora',
			cancelTip: 'Dejar de editar',
			save: 'Guardar búsqueda',
			saveTip: 'Guardar la búsqueda con ese nombre'
		}
	},
	reset: {
		title: 'Borrar todos los datos',
		text: 'Borra de este equipo las tareas, el tiempo imputado, los planes, los Projects configurados, las vistas guardadas y las preferencias, y quita el token de GitHub del llavero. Lo que ya está en GitHub no se toca. No se puede deshacer.',
		open: 'Borrar todos los datos…',
		openTip: 'Pide confirmación para borrar todos los datos de este equipo',
		word: 'BORRAR',
		confirmBefore: 'Escribe ',
		confirmAfter: ' para confirmar:',
		confirm: 'Borrar todo',
		confirming: 'Borrando…',
		confirmTip: 'Borrar todo y reiniciar la app; no se puede deshacer',
		cancelTip: 'No borrar nada'
	}
} as const;
