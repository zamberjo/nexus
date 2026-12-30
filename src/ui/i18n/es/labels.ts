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
	},
	hiddenComment: {
		resolved: 'Oculto: resuelto',
		outdated: 'Oculto: desactualizado',
		offTopic: 'Oculto: fuera de tema',
		duplicate: 'Oculto: duplicado',
		spam: 'Oculto: spam',
		abuse: 'Oculto: ofensivo',
		lowQuality: 'Oculto: baja calidad',
		other: 'Oculto en GitHub',
		showTip: 'Ver el comentario, que está oculto en GitHub',
		hideTip: 'Volver a ocultar el comentario'
	}
} as const;
