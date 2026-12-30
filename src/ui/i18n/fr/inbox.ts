import type { Translation } from '../catalog';
import type { inbox as es } from '../es/inbox';

/** The «Bandeja» screen (/inbox): list, table, roadmap, filters and saved views. */
export const inbox: Translation<typeof es> = {
	title: 'Tâches',
	local: 'locale',
	openDetailTip: '{title} · ouvrir le détail',
	plannedToday: 'Planifiée pour aujourd’hui',
	layout: {
		group: 'Vue',
		tableOrRoadmap: 'Tableau ou roadmap',
		kanban: 'Kanban',
		kanbanTip: 'Voir le Kanban (V K)',
		list: 'Liste',
		listTip: 'Voir les Tâches en liste (V L)',
		table: 'Tableau',
		tableTip: 'Voir les Tâches en tableau (V T)',
		roadmap: 'Roadmap',
		roadmapTip: 'Voir sur le calendrier les tâches qui ont une échéance (V R)'
	},
	savedViews: {
		save: 'Enregistrer la vue',
		saveTip: 'Enregistrer sous un nom la recherche, les filtres et la vue ; elle apparaît dans la barre latérale',
		namePlaceholder: 'Nom de la vue…',
		name: 'Nom de la vue',
		confirm: 'Enregistrer',
		confirmTip: 'Enregistrer la vue sous ce nom',
		saved: 'Vue « {name} » enregistrée'
	},
	filters: {
		add: 'Filtre',
		addTip: 'Ajouter un filtre : dépôt, label, personne, colonne, état de la PR…',
		filterBy: 'Filtrer par {kind}',
		toggleOther: 'Activer ou retirer le filtre « {name} »',
		back: 'Revenir aux types de filtre',
		remove: 'Retirer le filtre {name}',
		removeTip: 'Retirer ce filtre',
		search: 'Rechercher dans la vue',
		searchPlaceholder: 'Rechercher dans la vue…',
		plannedToday: 'Planifiées aujourd’hui',
		unestimated: 'À estimer',
		includeCompleted: 'Inclure les terminées',
		kind: {
			repo: 'dépôt',
			label: 'label',
			assignee: 'assigné',
			column: 'colonne',
			pr: 'PR'
		},
		chip: {
			today: 'aujourd’hui',
			planned: 'planifiées',
			notPlanned: 'non planifiées',
			estimate: 'estimation',
			unestimated: 'à estimer',
			completed: 'terminées',
			included: 'incluses'
		}
	},
	count: {
		tasks: '{count} {count|tâche|tâches}',
		dated: '{count} avec échéance',
		estimated: 'estimées'
	},
	group: {
		tip: 'Regrouper la liste par colonne, dépôt, priorité ou personne',
		label: 'Regrouper',
		by: 'Regrouper par',
		option: 'Par {name}',
		none: 'Aucun critère',
		column: 'Colonne',
		repo: 'Dépôt',
		priority: 'Priorité',
		assignee: 'Assigné',
		all: 'Toutes',
		localTasks: 'Tâches locales',
		noColumn: 'Sans colonne',
		unassigned: 'Non assignées',
		expand: 'Déplier',
		fold: 'Replier',
		toggle: '{action} {name}',
		toggleTip: '{action} le groupe',
		estimated: 'estimé'
	},
	syncBanner: {
		savedCopy: 'Copie de {time}',
		onReconnect: 'Les changements de colonne et de priorité seront envoyés au retour de la connexion.'
	},
	empty: {
		filteredTitle: 'Aucune tâche ne correspond aux filtres',
		filteredBody: 'Les filtres se cumulent : tous doivent être remplis. Retirez-en un pour élargir la recherche.',
		title: 'Aucune tâche ouverte',
		body: 'Connectez un Project dans Paramètres ou créez une tâche locale dans Aujourd’hui.',
		clear: 'Retirer les filtres',
		clearTip: 'Retirer tous les filtres et la recherche',
		create: 'Créer une tâche dans Aujourd’hui',
		createTip: 'Aller à Aujourd’hui (Alt 1)'
	},
	row: {
		select: 'Sélectionner {title}',
		planDay: '+ jour',
		planDayTip: 'Planifier pour aujourd’hui (P)',
		unestimated: 'à estimer',
		estimated: 'estimé',
		untracked: 'rien saisi',
		tracked: 'saisi',
		pauseTip: 'Mettre en pause le chronomètre de cette tâche (Ctrl .)',
		startTip: 'Chronométrer cette tâche (Ctrl ↵)',
		pause: 'Mettre en pause',
		start: 'Démarrer le chronomètre'
	},
	table: {
		title: 'Titre',
		issue: 'Dépôt · nº',
		column: 'Colonne',
		priority: 'Priorité',
		estimate: 'Estimé',
		tracked: 'Saisi',
		pr: 'PR',
		due: 'Échéance',
		sortTip: 'Trier par {name} ; un autre clic inverse l’ordre'
	},
	roadmap: {
		task: 'Tâche',
		week: 'sem. {date}',
		emptyTitle: 'Aucune tâche n’a d’échéance',
		emptyBody: 'La roadmap présente par semaine les tâches qui ont une échéance. Faites-en glisser une depuis « Sans échéance » vers sa semaine, ou fixez-la dans le détail.',
		dueTip: '{title} · échéance le {date}',
		undated: 'Sans échéance',
		undatedToggle: 'Replier ou déplier « Sans échéance »',
		undatedToggleTip: 'Replier ou déplier',
		undatedHint: 'Glissez-les sur une semaine pour fixer leur échéance',
		dragTip: 'Glissez « {title} » sur une semaine pour fixer son échéance'
	},
	shortcuts: {
		move: 'se déplacer',
		detail: 'détail',
		select: 'sélectionner',
		planToday: 'planifier aujourd’hui',
		timer: 'chronomètre',
		density: 'densité',
		search: 'rechercher'
	},
	selection: {
		count: '{count} {count|sélectionnée|sélectionnées}',
		moveTo: 'Déplacer vers une colonne',
		movePlaceholder: 'Déplacer vers…',
		moved: '{count} {count|tâche déplacée|tâches déplacées}',
		plan: 'Planifier aujourd’hui',
		planTip: 'Planifier pour aujourd’hui les tâches sélectionnées',
		planned: '{count} {count|tâche planifiée|tâches planifiées} aujourd’hui',
		complete: 'Terminer',
		completeTip: 'Marquer comme terminées les tâches sélectionnées (annulable)',
		clear: 'Effacer la sélection (Esc)',
		clearTip: 'Effacer la sélection (Esc)'
	}
};
