export const common = {
	retry: 'Reintentar',
	cancel: 'Cancelar',
	close: 'Cerrar',
	localTask: 'tarea local',
	unestimated: 'sin estimar',
	syncFailed: 'No se pudo sincronizar con GitHub',
	syncRetryTip: 'Volver a sincronizar con GitHub ahora (R)',
	syncedAt: 'Sincronizado a las {time}',
	/** Name on the space bar. */
	spaceKey: 'Espacio',
	minutesCount: (n: number) => (n === 1 ? '1 minuto' : `${n} minutos`)
} as const;
