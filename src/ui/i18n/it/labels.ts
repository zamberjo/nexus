import type { Translation } from '../catalog';
import type { labels as es } from '../es/labels';

/** Names of domain values that several screens show. */
export const labels: Translation<typeof es> = {
	descriptionChanged: {
		by: '{editor} ha modificato la descrizione',
		many: '{count} descrizioni sono cambiate',
		markTip: '{editor} ha modificato la descrizione dall’ultima volta che hai aperto l’attività',
		banner: '{editor} ha modificato la descrizione · {date}',
		someone: 'Qualcuno'
	},
	priority: {
		urgent: 'Urgente',
		high: 'Alta',
		medium: 'Media',
		low: 'Bassa',
		none: 'Nessuna priorità'
	},
	prState: {
		draft: 'bozza',
		open: 'aperta',
		inReview: 'in review',
		merged: 'unita',
		closed: 'chiusa'
	},
	hiddenComment: {
		resolved: 'Nascosto: risolto',
		outdated: 'Nascosto: obsoleto',
		offTopic: 'Nascosto: fuori tema',
		duplicate: 'Nascosto: duplicato',
		spam: 'Nascosto: spam',
		abuse: 'Nascosto: offensivo',
		lowQuality: 'Nascosto: bassa qualità',
		other: 'Nascosto su GitHub',
		showTip: 'Vedi il commento, che è nascosto su GitHub',
		hideTip: 'Nascondi di nuovo il commento'
	}
};
