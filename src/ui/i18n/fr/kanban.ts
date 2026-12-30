import type { Translation } from '../catalog';
import type { kanban as es } from '../es/kanban';

export const kanban: Translation<typeof es> = {
	title: 'Kanban',
	views: {
		label: 'Vue',
		kanban: 'Kanban',
		list: 'Liste',
		listTip: 'Tâches en liste (V L)',
		table: 'Tableau',
		tableTip: 'Tâches en tableau (V T)'
	},
	projectLabel: 'Project',
	legend: {
		label: 'Colonnes',
		title: 'Colonnes',
		expandTip: 'Déplier la colonne {name}',
		foldTip: 'Replier la colonne {name} en onglet'
	},
	excluded: {
		showTip: 'Afficher les colonnes exclues par le filtre d’importation : leurs tâches ne sont pas synchronisées',
		hideTip: 'Masquer les colonnes non synchronisées (à modifier dans Paramètres, dans le filtre du Project)',
		show: (n: number) => `Afficher ${n} ${n < 2 ? 'colonne non synchronisée' : 'colonnes non synchronisées'}`,
		hide: 'Masquer les colonnes non synchronisées',
		notice: 'Colonne exclue par le filtre : la tâche quittera Nexus à la prochaine synchronisation.'
	},
	sync: {
		savedCopy: 'Tableau tel qu’à {time}',
		onReconnect: 'Vos déplacements sont enregistrés et seront envoyés au retour de la connexion.'
	},
	empty: {
		title: 'Vous ne suivez encore aucun Project GitHub',
		body: 'Ajoutez-en un dans Paramètres et ses colonnes apparaîtront ici.',
		action: 'Ajouter un Project dans Paramètres',
		actionTip: 'Aller à Paramètres › Projects'
	},
	column: {
		showLabel: 'Afficher la colonne {name} ({count})',
		showTip: 'Afficher la colonne {name} ({count}) (Shift →)',
		label: 'Colonne {name}',
		estimateTip: 'Total des estimations de la colonne',
		tasksLabel: 'tâches de {name}',
		empty: 'Aucune tâche',
		without: 'Sans colonne',
		withoutTasksLabel: 'tâches sans colonne'
	},
	card: {
		local: 'locale',
		running: 'Chronomètre en cours',
		openTip: '{title} · ouvrir le détail',
		sprint: 'Sprint',
		domain: 'Domain',
		comments: '{count} {count|commentaire|commentaires}',
		moveLeftTip: 'Déplacer vers la colonne précédente ; GitHub est mis à jour à la synchronisation (Alt ←)',
		moveLeft: 'Déplacer vers la colonne précédente',
		moveRightTip: 'Déplacer vers la colonne suivante ; GitHub est mis à jour à la synchronisation (Alt →)',
		moveRight: 'Déplacer vers la colonne suivante',
		timerTip: 'Chronométrer cette tâche (Ctrl ↵)',
		timer: 'Chronométrer'
	},
	scroll: {
		position: '{shown} colonnes sur {total}',
		previous: 'Colonnes précédentes (Shift ←)',
		next: 'Colonnes suivantes (Shift →)'
	},
	footer: {
		pick: 'choisir une carte',
		move: 'changer de colonne',
		detail: 'détail',
		plan: 'planifier aujourd’hui',
		timer: 'chronomètre',
		columns: 'colonnes'
	},
	toast: {
		planned: '« {title} » dans le plan d’aujourd’hui',
		moveFailed: 'Impossible de déplacer « {title} » vers {column} : {error}'
	},
	/** Small chips shared by the board and other screens. */
	chips: {
		priorityTip: 'Priorité : {name}',
		prTip: 'PR #{number} · {state} · {title}',
		moveToColumn: 'Déplacer vers une colonne',
		noColumn: 'sans colonne',
		sprintShort: 'S{number}'
	}
};
