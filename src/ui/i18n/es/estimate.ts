export const estimate = {
	title: 'Sin estimar',
	intro: 'Sin estimación no cuentan en la capacidad del día. Elige con un clic o con las teclas',
	introAnd: 'y',
	progress: '{done} de {total} estimadas',
	sync: {
		savedCopy: 'Última sincronización a las {time}',
		onReconnect: 'Las estimaciones quedan guardadas aquí y se envían al campo del Project al reconectar.'
	},
	empty: {
		title: 'Todo está estimado',
		body: 'Tus tareas abiertas ya cuentan en la capacidad del día. Las nuevas aparecerán aquí.',
		goToday: 'Ir a Hoy',
		goTodayTip: 'Ir a la vista Hoy (Alt 1)'
	},
	row: {
		estimated: 'Estimada',
		openTip: '{title} · abrir el detalle',
		local: 'local',
		presetTip: 'Estimar en {duration}',
		presetTipWithKey: 'Estimar en {duration} ({key})',
		customPlaceholder: 'otra…',
		customLabel: 'Otra estimación (1h30, 45m)',
		skip: 'Omitir',
		skipped: 'Omitida',
		skipTip: 'Dejarla para luego y pasar a la siguiente (S)',
		unskipTip: 'Volver a proponerla (S)'
	},
	done: 'Todo estimado: ya cuentan en la capacidad del día.',
	footer: {
		move: 'moverse',
		estimate: 'estimar',
		custom: 'otra cantidad',
		skip: 'omitir',
		goToday: 'ir a Hoy'
	}
} as const;
