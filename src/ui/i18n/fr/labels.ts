import type { Translation } from '../catalog';
import type { labels as es } from '../es/labels';

/** Names of domain values that several screens show. */
export const labels: Translation<typeof es> = {
	descriptionChanged: {
		by: '{editor} a modifié la description',
		many: '{count} descriptions ont changé',
		markTip: '{editor} a modifié la description depuis votre dernière ouverture de la tâche',
		banner: '{editor} a modifié la description le {date}',
		someone: 'Quelqu’un'
	},
	priority: {
		urgent: 'Urgente',
		high: 'Haute',
		medium: 'Moyenne',
		low: 'Basse',
		none: 'Sans priorité'
	},
	prState: {
		draft: 'brouillon',
		open: 'ouverte',
		inReview: 'en review',
		merged: 'fusionnée',
		closed: 'fermée'
	},
	hiddenComment: {
		resolved: 'Masqué : résolu',
		outdated: 'Masqué : obsolète',
		offTopic: 'Masqué : hors sujet',
		duplicate: 'Masqué : doublon',
		spam: 'Masqué : spam',
		abuse: 'Masqué : offensant',
		lowQuality: 'Masqué : faible qualité',
		other: 'Masqué sur GitHub',
		showTip: 'Afficher le commentaire, masqué sur GitHub',
		hideTip: 'Masquer à nouveau le commentaire'
	}
};
