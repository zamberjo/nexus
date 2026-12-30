import type { Translation } from '../catalog';
import type { estimate as es } from '../es/estimate';

export const estimate: Translation<typeof es> = {
	title: 'À estimer',
	intro: 'Sans estimation, elles ne comptent pas dans la capacité du jour. Choisissez d’un clic ou au clavier',
	introAnd: 'et',
	progress: '{done} sur {total} estimées',
	sync: {
		savedCopy: 'Dernière synchronisation à {time}',
		onReconnect: 'Les estimations sont enregistrées ici et seront envoyées au champ du Project au retour de la connexion.'
	},
	empty: {
		title: 'Tout est estimé',
		body: 'Vos tâches ouvertes comptent déjà dans la capacité du jour. Les nouvelles apparaîtront ici.',
		goToday: 'Aller à Aujourd’hui',
		goTodayTip: 'Aller à l’écran Aujourd’hui (Alt 1)'
	},
	row: {
		estimated: 'Estimée',
		openTip: '{title} · ouvrir le détail',
		local: 'locale',
		presetTip: 'Estimer à {duration}',
		presetTipWithKey: 'Estimer à {duration} ({key})',
		customPlaceholder: 'autre…',
		customLabel: 'Autre estimation (1h30, 45m)',
		skip: 'Passer',
		skipped: 'Passée',
		skipTip: 'La laisser pour plus tard et passer à la suivante (S)',
		unskipTip: 'La proposer à nouveau (S)'
	},
	done: 'Tout est estimé : vos tâches comptent dans la capacité du jour.',
	footer: {
		move: 'se déplacer',
		estimate: 'estimer',
		custom: 'autre durée',
		skip: 'passer',
		goToday: 'aller à Aujourd’hui'
	}
};
