import type { Translation } from '../catalog';
import type { shell as es } from '../es/shell';

/** The app shell and what every screen shares: sidebar, top bar, palette, shortcuts help, toasts, timer, idle prompt, tray and error messages. */
export const shell: Translation<typeof es> = {
	appName: 'Nexus',
	/** Reference shown for a task that has no GitHub issue. */
	localReference: 'locale',
	sidebar: {
		expand: 'Déplier la barre latérale (Ctrl B)',
		collapse: 'Replier la barre latérale (Ctrl B)',
		toggleTip: 'Masquer ou afficher la barre latérale (Ctrl B)',
		searchTip: 'Rechercher des tâches ou exécuter des commandes (Ctrl K)',
		searchAria: 'Rechercher ou exécuter (Ctrl K)',
		search: 'Rechercher, exécuter…',
		accountConnected: 'GitHub connecté',
		accountDisconnected: 'GitHub non connecté'
	},
	nav: {
		today: 'Aujourd’hui',
		todayTip: 'Aujourd’hui (Alt 1)',
		week: 'Semaine',
		weekTip: 'Planifier la semaine ou le sprint (Alt 6)',
		inbox: 'Tâches',
		inboxTip: 'Tâches (Alt 2)',
		github: 'Inbox',
		githubTip: 'Inbox GitHub : ce qu’on vous demande, vos PR et ce que vous suivez (Alt 4)',
		githubCountsTip: (urgent: number, unread: number) => `Inbox · ${urgent} ${urgent < 2 ? 'urgent' : 'urgents'} · ${unread} ${unread < 2 ? 'non lu' : 'non lus'} (Alt 4)`,
		githubUrgentAria: 'Inbox, {count} {count|urgent|urgents}',
		githubGroupTip: 'Voir seulement « {title} » ({number})',
		unestimated: 'À estimer',
		unestimatedTip: 'Estimer vos tâches sans estimation (Alt 5)',
		unestimatedCountTip: '{count} de vos tâches {count|est|sont} à estimer : {count|elle ne compte|elles ne comptent} pas dans la capacité du jour (Alt 5)',
		projects: 'Projects',
		kanban: 'Kanban',
		kanbanTip: 'Kanban (Alt 3)',
		projectTip: 'Kanban de {owner} · {title}',
		savedSearches: 'Recherches enregistrées',
		newSearch: 'Nouvelle recherche enregistrée',
		newSearchTip: 'Nouvelle recherche enregistrée (dans Paramètres)',
		savedSearchTip: 'Recherche enregistrée « {name} » : {query}',
		savedViews: 'Vues enregistrées',
		savedViewTip: 'Vue enregistrée « {name} »',
		deleteViewTip: 'Supprimer cette vue enregistrée (les tâches ne sont pas touchées)',
		deleteViewAria: 'Supprimer la vue {name}',
		viewDeleted: 'Vue « {name} » supprimée',
		settings: 'Paramètres',
		settingsTip: 'Paramètres (Ctrl ,)'
	},
	update: {
		notice: 'Nouvelle version',
		noticeTip: 'Nexus {version} est disponible : voir les nouveautés et mettre à jour',
		title: 'Nexus {version} est disponible',
		noNotes: 'Cette version n’a pas de notes.',
		how: 'Nexus télécharge l’installateur, vérifie que c’est bien celui publié par GitHub et l’installe. Le système vous demandera l’autorisation. Vos données sont conservées.',
		manual: 'Cette installation ne peut pas être mise à jour depuis l’app : téléchargez le fichier depuis la page de la version.',
		install: 'Télécharger et installer',
		installTip: 'Télécharger cette version et l’installer',
		downloading: 'Téléchargement…',
		installing: 'Installation… Si le système demande votre mot de passe, saisissez-le pour continuer.',
		percent: '{percent} %',
		progressLabel: 'Progression de la mise à jour',
		installed: 'La nouvelle version est installée. Quittez Nexus et rouvrez-le : d’ici là, l’ancienne continue de tourner, même si vous fermez la fenêtre.',
		opened: 'L’installateur est ouvert. Quand il aura terminé, quittez Nexus et rouvrez-le : d’ici là, l’ancienne version continue de tourner, même si vous fermez la fenêtre.',
		quit: 'Quitter Nexus',
		quitTip: 'Arrêter le chronomètre s’il y a lieu, synchroniser et quitter complètement',
		page: 'Voir sur GitHub',
		pageTip: 'Ouvrir la page de cette version sur GitHub, dans le navigateur',
		close: 'Fermer',
		closeTip: 'Fermer (Esc). L’avis reste dans la barre latérale'
	},
	crumb: {
		today: 'Aujourd’hui',
		week: 'Semaine',
		inbox: 'Tâches',
		projects: 'Projects',
		kanban: 'Kanban',
		github: 'Inbox',
		savedSearches: 'Recherches enregistrées',
		settings: 'Paramètres',
		task: 'Tâche'
	},
	sync: {
		running: 'Synchronisation…'
	},
	palette: {
		aria: 'Command Palette',
		tabsAria: 'Type de résultat',
		tabs: {
			all: 'Tout',
			tasks: 'Tâches',
			actions: 'Actions',
			nav: 'Aller à'
		},
		tabTip: 'Afficher : {what} (Tab change d’onglet)',
		allResults: 'tous les résultats',
		commands: {
			goToday: 'Aller à Aujourd’hui',
			goWeek: 'Aller à Semaine',
			goInbox: 'Aller à Tâches',
			goKanban: 'Aller à Kanban',
			goGitHub: 'Aller à Inbox GitHub',
			goEstimate: 'Aller à « À estimer »',
			goSettings: 'Aller à Paramètres',
			lightTheme: 'Passer au thème clair',
			darkTheme: 'Passer au thème sombre',
			sync: 'Synchroniser avec GitHub',
			resumeTimer: 'Reprendre le chronomètre',
			pauseTimer: 'Mettre le chronomètre en pause',
			help: 'Raccourcis clavier',
			create: 'Créer la tâche « {title} »'
		},
		actions: {
			open: 'Ouvrir dans le panneau',
			timer: 'Chronométrer',
			plan: 'Planifier pour aujourd’hui',
			move: 'Déplacer vers une colonne…',
			assign: 'Assigner à…',
			github: 'Ouvrir sur GitHub',
			estimate: 'Estimer…'
		},
		assignHint: {
			remove: 'retirer',
			add: 'assigner'
		},
		estimateNone: 'À estimer',
		estimateTyped: '{minutes} minutes ({duration})',
		modes: {
			move: 'Déplacer vers une colonne',
			assign: 'Assigner à',
			estimate: 'Estimer'
		},
		sections: {
			openTasks: 'Tâches ouvertes',
			tasks: 'Tâches · {count}',
			actionsOn: 'Actions sur « {title} »',
			nav: 'Aller à',
			commands: 'Commandes'
		},
		placeholder: {
			root: 'Recherchez des tâches (#42, repo:acme/api, status:"In Progress") ou tapez une action…',
			estimate: 'Minutes, ou choisissez une option…',
			filter: 'Filtrer…'
		},
		searching: 'Recherche…',
		noResults: 'Aucun résultat pour « {query} »',
		empty: 'Rien à choisir ici.',
		tips: {
			title: 'Essayez',
			goTo: '« Aller à… » Aujourd’hui, Tâches, Kanban, Inbox ou Paramètres',
			syntax: '#numéro pour aller à une issue, repo:owner/nom ou status:"In Progress"'
		},
		preview: {
			estimated: 'Estimé',
			now: 'Maintenant',
			tracking: 'chronomètre en cours'
		},
		footer: {
			navigate: 'naviguer',
			open: 'ouvrir',
			apply: 'appliquer',
			timer: 'chronométrer',
			plan: 'planifier aujourd’hui',
			filter: 'filtrer par type',
			close: 'fermer',
			back: 'retour'
		}
	},
	shortcutsHelp: {
		title: 'Raccourcis clavier',
		closeTip: 'Fermer l’aide (Esc)',
		note: 'Les touches seules sont ignorées pendant que vous écrivez dans un champ.',
		onlyThisTip: 'Voir seulement les raccourcis de cet écran',
		allTip: 'Voir aussi les raccourcis des autres écrans',
		hideOthers: 'Masquer ceux des autres écrans',
		showOthers: 'Voir ceux des autres écrans ({count})'
	},
	shortcuts: {
		global: {
			title: 'Sur tous les écrans',
			palette: 'Command Palette',
			today: 'Aller à Aujourd’hui',
			inbox: 'Aller aux Tâches',
			kanban: 'Aller au Kanban',
			github: 'Aller à l’Inbox GitHub',
			estimate: 'Aller à « À estimer »',
			week: 'Aller à la semaine',
			settings: 'Paramètres',
			timer: 'Mettre en pause ou reprendre le chronomètre',
			sidebar: 'Masquer ou afficher la barre latérale',
			undo: 'Annuler la dernière action',
			help: 'Cette aide'
		},
		today: {
			title: 'Aujourd’hui',
			next: 'Tâche suivante (aussi ↓)',
			previous: 'Tâche précédente (aussi ↑)',
			open: 'Ouvrir le détail',
			timer: 'Chronométrer la tâche sélectionnée',
			log: 'Saisir du temps (1 +15 min · 2 +30 min · 3 +1 h · T autre)',
			day: 'Jour précédent (→ suivant)',
			retry: 'Relancer la synchronisation en cas d’échec',
			complete: 'Terminer ou rouvrir',
			plan: 'Planifier ou retirer du jour',
			estimate: 'Estimer',
			github: 'Ouvrir l’issue sur GitHub',
			capacity: 'Modifier la capacité du jour',
			reorder: 'Monter dans le plan (Alt+↓ descend)',
			density: 'Basculer densité compacte / aérée'
		},
		week: {
			title: 'Semaine',
			next: 'Carte suivante (K, précédente)',
			move: 'Passer la carte au jour suivant (←, au précédent)',
			weekday: 'La planifier le lundi (2 mardi… 7 dimanche)',
			remove: 'La retirer de son jour',
			open: 'Ouvrir le détail',
			timer: 'Chronométrer ou mettre en pause',
			complete: 'Terminer ou rouvrir',
			period: 'Période suivante (←, précédente)',
			kinds: 'Voir la semaine (S, le sprint)',
			today: 'Revenir à aujourd’hui',
			search: 'Rechercher parmi les tâches non planifiées'
		},
		inbox: {
			title: 'Tâches',
			next: 'Suivante (K, précédente)',
			open: 'Ouvrir dans le panneau',
			github: 'Ouvrir l’issue sur GitHub',
			select: 'Sélectionner pour des actions groupées',
			search: 'Rechercher',
			views: 'Liste (V T tableau, V R roadmap, V K Kanban)',
			density: 'Basculer densité compacte / aérée',
			clearSelection: 'Effacer la sélection'
		},
		github: {
			title: 'Inbox GitHub',
			next: 'Suivant (K, précédent)',
			open: 'Ouvrir le détail',
			github: 'Ouvrir sur GitHub',
			done: 'Marquer comme traité (Shift+E, son dépôt ; Alt+E, tout le groupe)',
			snooze: 'Reporter (1 après-midi · 2 demain · 3 semaine · 4 choisir)',
			mute: 'Mettre le fil en sourdine',
			read: 'Marquer comme lu ou non lu (Shift+U, son dépôt ; Alt+U, tout le groupe)',
			plan: 'Planifier aujourd’hui (pour une PR, l’issue qu’elle ferme)',
			issue: 'Ouvrir l’issue que ferme la PR',
			timer: 'Chronométrer (si c’est déjà une tâche)',
			group: 'Filtrer par groupe (2, 3, 4 ; à nouveau, tous)',
			layout: 'Groupée (V L, liste dense)',
			search: 'Rechercher',
			reply: 'Actualiser l’Inbox (détail ouvert, répondre)',
			close: 'Fermer le détail'
		},
		estimate: {
			title: 'À estimer',
			next: 'Tâche suivante (K, précédente)',
			preset: 'Première estimation en un clic (2, 3… les suivantes)',
			other: 'Taper une autre durée (1h30, 45m)',
			skip: 'Passer la tâche et aller à la suivante',
			open: 'Ouvrir le détail'
		},
		kanban: {
			title: 'Kanban',
			move: 'Déplacer la carte active vers la colonne précédente (Alt → suivante)',
			open: 'Ouvrir la carte',
			timer: 'Chronométrer la carte',
			plan: 'Planifier la carte pour aujourd’hui',
			columns: 'Colonnes suivantes ou déplier celle qui est repliée (Shift ← précédentes)',
			github: 'Ouvrir l’issue sur GitHub'
		},
		detail: {
			title: 'Détail d’une tâche',
			next: 'Tâche suivante (K, précédente)',
			scroll: 'Descendre dans le détail (↑, monter ; Pg suiv et Pg préc, un écran ; Début et Fin)',
			timer: 'Chronométrer ou mettre en pause (aussi Ctrl+↵)',
			deepWork: 'Deep Work : rien que cette tâche, avec compte à rebours',
			copy: 'Copier la description en Markdown',
			plan: 'Ajouter au plan d’aujourd’hui',
			log: 'Saisir du temps à la main',
			complete: 'Terminer ou rouvrir',
			github: 'Ouvrir l’issue sur GitHub',
			fullScreen: 'Plein écran',
			close: 'Fermer (en plein écran, F ou Esc revient au panneau)'
		},
		settings: {
			title: 'Paramètres',
			sections: 'Apparence (2 Préférences, 3 Compte, 4 Projects, 5 Inbox, 6 Données)'
		},
		palette: {
			title: 'Command Palette',
			open: 'Ouvrir la tâche ou choisir',
			timer: 'Chronométrer la tâche',
			plan: 'La planifier pour aujourd’hui',
			create: 'Créer une tâche avec le texte tapé',
			filter: 'Filtrer par type : tout, tâches, actions ou écrans',
			back: 'Revenir en arrière ou fermer'
		}
	},
	toasts: {
		undo: 'Annuler',
		undoTip: 'Annuler l’action (Ctrl Z)',
		closeTip: 'Fermer la notification',
		closeAria: 'Fermer la notification'
	},
	undo: {
		moved: 'Déplacée vers {column}',
		unplanned: 'Retirée du plan',
		completed: 'Tâche terminée',
		completedTitle: '« {title} » terminée',
		blockDeleted: 'Bloc supprimé',
		completedMany: '{count} {count|tâche terminée|tâches terminées}'
	},
	timer: {
		openTaskTip: 'Ouvrir la tâche chronométrée',
		pauseAria: 'Mettre le chronomètre en pause (Ctrl .)',
		pauseTip: 'Mettre en pause : clôt le bloc de temps en cours (Ctrl .)',
		resumeTip: 'Reprendre : ouvre un nouveau bloc sur la dernière tâche chronométrée (Ctrl .)',
		startTip: 'Démarrer le chronomètre de la tâche ouverte (Ctrl .)',
		resume: 'Reprendre',
		start: 'Démarrer'
	},
	idle: {
		/** Split around the minutes: «Vous avez passé <minutes> sans activité». */
		titleBefore: 'Vous avez passé',
		titleAfter: 'sans activité',
		/** Split around the times: «De <from> à <to>. Que faisiez-vous ?». */
		from: 'De',
		to: 'à',
		question: '. Que faisiez-vous ?',
		keepTip: 'Ce temps compte pour la tâche du chronomètre (Esc)',
		keep: 'Toujours sur « {title} »',
		keepHint: 'Ce temps reste au chronomètre',
		breakTip: 'Ce temps ne compte pas : il est déduit du chronomètre',
		break: 'C’était une pause',
		breakHintRunning: 'Déduit du chronomètre',
		breakHintStopped: 'Saisi nulle part',
		assignTitle: 'Saisir sur une tâche',
		searchPlaceholder: 'Rechercher : #numéro ou titre',
		searchAria: 'Rechercher une tâche',
		taskTip: 'Saisir ce temps sur cette tâche comme bloc manuel',
		emptyPlan: 'Aucune tâche dans le plan d’aujourd’hui : recherchez-en une.',
		noMatch: 'Aucune tâche ouverte ne correspond.'
	},
	tray: {
		pause: 'Pause',
		/** Rust replaces `{title}` with the running task's title, shortened. */
		complete: 'Terminer « {title} »',
		stopped: 'Aucun chronomètre en cours',
		resume: 'Reprendre la dernière tâche',
		plan: 'Plan d’aujourd’hui',
		open: 'Ouvrir Nexus',
		quit: 'Quitter',
		inbox: (n: number) => `Inbox : ${n} ${n < 2 ? 'urgent' : 'urgents'}`
	},
	age: {
		/** Also follows «il y a», so it has to read as a duration. */
		now: '< 1 min',
		minutes: '{count} min',
		hours: '{count} h',
		days: '{count} j'
	},
	errors: {
		validation: 'Valeur non valide : {detail}',
		githubAuth: 'GitHub a refusé le token. Vérifiez qu’il n’a pas expiré et qu’il a les permissions read:project et repo.',
		githubNotConnected: 'Connectez votre compte GitHub dans Paramètres.',
		githubRateLimit: 'GitHub a limité les requêtes. Réessayez à partir de {time}.',
		network: 'Connexion à GitHub impossible. Vérifiez votre connexion internet.',
		githubForbidden:
			'Le token n’a pas la permission de lire ceci sur GitHub. Un token classique a besoin de read:project et repo ; un token à granularité fine, de l’accès à l’organisation et de sa permission « Projects ».',
		githubUnavailable: 'GitHub n’a pas répondu à temps (malgré plusieurs tentatives). Relancez la synchronisation dans un moment.',
		githubUnexpected: 'Réponse inattendue de GitHub : {detail}',
		projectAlreadyConfigured: 'Ce Project est déjà configuré. Retirez-le d’abord si vous voulez changer l’association de ses champs.',
		notFound: 'Introuvable : l’élément a peut-être été supprimé, ou le token n’y a plus accès.',
		taskNotLinked: 'C’est une tâche locale : elle n’a pas d’issue sur GitHub.',
		browserOpen: 'Impossible d’ouvrir le navigateur : {detail}',
		storage: 'Impossible d’enregistrer sur cet ordinateur : {detail}',
		updateRejected: 'L’installateur téléchargé ne correspond pas à celui publié par GitHub : il n’a pas été installé. Réessayez ou téléchargez-le depuis la page de la version.',
		updateFailed: 'Installation impossible : {detail}'
	}
};
