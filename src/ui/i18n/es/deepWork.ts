/** Deep Work: the full-window session and its scripts in Settings. */
export const deepWork = {
	name: 'Deep Work',
	intro: 'Solo esta tarea en pantalla y sin avisos del Inbox hasta que acabe el tiempo. ¿Cuánto rato?',
	minutes: '{minutes} min',
	startTip: 'Empezar una sesión de {minutes} minutos y cronometrar la tarea',
	stop: 'Terminar antes',
	stopTip: 'Acabar la sesión ya. El cronómetro sigue en marcha',
	finished: 'Han pasado los {minutes} minutos. El cronómetro sigue en marcha: haz otra sesión, páralo para descansar o vuelve a la app.',
	pause: 'Parar y descansar',
	pauseTip: 'Parar el cronómetro y salir',
	leave: 'Salir',
	leaveTip: 'Volver a la app sin tocar el cronómetro (Esc)',
	notification: 'Sesión de {minutes} minutos terminada',
	hookFailed: 'El script de Deep Work no se ha podido ejecutar: {error}',
	open: 'Deep Work',
	openTip: 'Trabajar solo en esta tarea, a ventana completa y con cuenta atrás (D)',
	settings: {
		title: 'Scripts de Deep Work',
		help: 'Nexus ejecuta estos scripts tuyos al empezar y al terminar una sesión, para silenciar el chat, cambiar tu estado o llamar a un webhook con curl. Créalos en esta carpeta con permiso de ejecución:',
		found: 'listo',
		missing: 'no existe o no es ejecutable',
		variables: 'Reciben NEXUS_TASK_TITLE, NEXUS_TASK_REFERENCE y NEXUS_MINUTES como variables de entorno.'
	}
} as const;
