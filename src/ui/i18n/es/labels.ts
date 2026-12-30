/** Names of domain values that several screens show. */
export const labels = {
	descriptionChanged: {
		by: '{editor} cambió la descripción',
		many: '{count} descripciones han cambiado',
		markTip: '{editor} cambió la descripción desde la última vez que abriste la tarea',
		banner: '{editor} cambió la descripción el {date}',
		someone: 'Alguien'
	},
	priority: {
		urgent: 'Urgente',
		high: 'Alta',
		medium: 'Media',
		low: 'Baja',
		none: 'Sin prioridad'
	},
	prState: {
		draft: 'borrador',
		open: 'abierta',
		inReview: 'en revisión',
		merged: 'fusionada',
		closed: 'cerrada'
	}
} as const;
