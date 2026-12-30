import type { Translation } from '../catalog';
import type { settings as es } from '../es/settings';

/** Settings screens: the six subpages under /settings/<section>. */
export const settings: Translation<typeof es> = {
	title: 'Paramètres',
	saved: 'Enregistré',
	sections: {
		appearance: { title: 'Apparence', subtitle: 'Langue, thème et densité des listes.' },
		preferences: { title: 'Préférences', subtitle: 'Estimation, chronomètre et inactivité.' },
		account: { title: 'Compte GitHub', subtitle: 'Le compte avec lequel Nexus lit vos Projects.' },
		projects: { title: 'Projects', subtitle: 'Les Projects GitHub suivis par Nexus.' },
		inbox: { title: 'Inbox GitHub', subtitle: 'Les dépôts suivis et vos recherches enregistrées.' },
		data: { title: 'Données', subtitle: 'Tout reste sur votre ordinateur (local-first).' }
	},
	nav: {
		label: 'Sections des Paramètres',
		sectionTip: '{title} : {subtitle} ({key})',
		shortcuts: 'Raccourcis clavier',
		shortcutsTip: 'Voir tous les raccourcis clavier (?)'
	},
	unknownSection: 'Cette section des Paramètres n’existe pas.',
	needsAccount: {
		title: 'Aucun compte GitHub',
		text: 'Connectez votre compte GitHub pour {what}. En attendant, vous pouvez utiliser des tâches locales.',
		connect: 'Connecter GitHub',
		connectTip: 'Aller à « Compte GitHub » pour coller un token (3)',
		forProjects: 'choisir les Projects dont vous voulez voir les tâches dans Nexus',
		forInbox: 'voir votre Inbox, suivre des dépôts et enregistrer des recherches'
	},
	language: {
		title: 'Langue',
		help: 'La fenêtre se recharge au changement. Le chronomètre ne s’arrête pas.',
		system: 'Celle du système ({language})'
	},
	theme: {
		title: 'Thème',
		help: '« Système » suit le thème clair ou sombre du système d’exploitation.',
		system: { label: 'Système', hint: 'Change avec le bureau', tip: 'Suivre le thème clair ou sombre du système' },
		light: { label: 'Clair', hint: 'Fond chaud, texte sombre', tip: 'Toujours utiliser le thème clair' },
		dark: { label: 'Sombre', hint: 'Moins lumineux la nuit', tip: 'Toujours utiliser le thème sombre' }
	},
	density: {
		title: 'Densité des listes',
		help: 'S’applique à Aujourd’hui, aux Tâches et à l’Inbox. Vous pouvez aussi la changer depuis chaque vue.',
		compact: {
			name: 'Compacte',
			text: 'Une ligne par tâche. L’écran en affiche davantage : idéal pour passer en revue et réordonner.',
			data: 'ligne 44 px · ~17 tâches visibles'
		},
		comfortable: {
			name: 'Aérée',
			text: 'Deux lignes avec dépôt, labels, PR et checks. L’estimation et le temps ressortent davantage.',
			data: 'ligne 64 px · ~12 tâches visibles'
		},
		cardTip: 'Utiliser la densité {density} dans toutes les listes',
		perView: 'Mémoriser la densité par vue',
		perViewHelp: 'Aujourd’hui, Tâches et Inbox peuvent avoir chacune la leur.',
		perViewOffTip: 'Ne plus mémoriser la densité de chaque liste : toutes utiliseront celle choisie ci-dessus',
		perViewOnTip: 'Chaque liste mémorise sa densité quand vous la changez depuis celle-ci',
		reset: 'Réinitialiser',
		resetTip: 'Oublier la densité de chaque liste et utiliser partout celle choisie ci-dessus',
		shortcut: 'Raccourci pour basculer dans n’importe quelle liste'
	},
	preferences: {
		estimate: {
			title: 'Estimation',
			helpBefore: 'Les estimations proposées en un clic dans les tâches et la palette. Séparez-les par des virgules : ',
			helpExample: '1h, 2h, 4h',
			helpOr: ' ou ',
			helpExample2: '90m',
			helpAfter: '.',
			presetsLabel: 'Estimations en un clic',
			invalid: (wrong: readonly string[]) => `Valeur non reconnue : « ${wrong.join(' », « ')} ». Utilisez des heures ou des minutes : 1h, 90m, 1h30.`
		},
		timer: {
			title: 'Chronomètre',
			stopOnClose: 'Arrêter le chronomètre en quittant Nexus',
			stopOnCloseHelp:
				'Avec l’icône dans la zone de notification, fermer la fenêtre ne fait que la masquer : on quitte avec « Quitter » dans son menu. Si vous désactivez cette option, le temps continue de compter app fermée jusqu’à ce que vous l’arrêtiez.',
			idle: 'Au retour après un moment sans souris ni clavier, demander ce que je faisais',
			idleFrom: 'à partir de',
			idleMinutes: 'minutes',
			idleMinutesLabel: 'Minutes d’inactivité',
			idleHelp: 'Vous pouvez laisser ce temps au chronomètre, le déduire comme pause ou le saisir sur une autre tâche.',
			idleUnavailable:
				'Ce bureau ne signale pas l’inactivité (elle est lue depuis GNOME ou le ScreenSaver de freedesktop) : la question ne sera pas posée.'
		}
	},
	scope: {
		title: 'Que récupérer de GitHub',
		help: 'Les issues, PR et notifications de ces organisations, personnes ou dépôts, et rien d’autre. Ce choix reste sur cet ordinateur : un autre peut en avoir un différent.',
		everything: 'Tout ce que voit votre token.',
		placeholder: 'organisation ou owner/repo',
		label: 'Organisation, personne ou dépôt',
		add: 'Ajouter',
		addTip: 'Ajouter à la liste ; rien ne change avant d’enregistrer',
		suggestionTip: 'Ajouter {owner} à la liste',
		remove: 'Retirer {entry}',
		invalid: '« {entry} » ne ressemble ni à une organisation, ni à une personne, ni à un dépôt (owner/repo).',
		consequence: 'Les tâches laissées de côté disparaissent de Nexus, leur temps est conservé, et elles reviennent si vous les incluez à nouveau. Vos recherches enregistrées ne sont pas limitées.',
		save: 'Enregistrer',
		saveTip: 'Appliquer et synchroniser à nouveau',
		outside: 'hors de votre sélection',
		outsideTip: 'Rien n’arrive de ce dépôt : il n’est pas dans « Que récupérer de GitHub » (Compte GitHub)'
	},
	account: {
		connection: 'Connexion',
		connectedAs: 'Compte connecté : ',
		tokenStored: 'Avec un token personnel conservé dans le trousseau du système.',
		disconnect: 'Déconnecter',
		disconnectTip: 'Déconnecter le compte : supprime le token du trousseau. Les tâches importées restent',
		manageProjects: 'Gérer les Projects',
		manageProjectsTip: 'Choisir les Projects GitHub suivis par Nexus (4)',
		pasteToken: 'Collez un token personnel GitHub. Il est conservé dans le trousseau du système, jamais dans la base de données de Nexus.',
		tokenPlaceholder: 'ghp_…',
		connect: 'Connecter',
		connecting: 'Connexion…',
		connectTip: 'Vérifier le token auprès de GitHub et le conserver dans le trousseau du système'
	},
	projects: {
		title: 'Projects suivis',
		help: 'Nexus synchronise leurs issues et envoie le temps saisi vers le champ de votre choix.',
		add: 'Ajouter un Project',
		addTip: 'Choisir un Project GitHub pour importer ses issues comme tâches : choisir, associer les champs et filtrer',
		emptyTitle: 'Aucun Project',
		emptyText:
			'Vous ne suivez encore aucun Project v2. Ajoutez-en un et ses issues deviendront des tâches ; en attendant, vous pouvez utiliser des tâches locales.',
		meta: 'Projects v2 · {count} {count|colonne|colonnes}',
		sync: 'Synchroniser',
		syncTip: 'Télécharger maintenant les issues du Project et envoyer la colonne, l’estimation et le temps modifiés dans Nexus',
		remove: 'Retirer',
		removeTip: 'Ne plus suivre ce Project dans Nexus ; rien ne change sur GitHub',
		columns: 'Colonnes : ',
		timeField: 'Temps saisi : {value}',
		timeNotSynced: 'non synchronisé',
		timeSyncedIn: 'synchronisé en {unit}',
		hours: 'heures',
		minutes: 'minutes',
		neverSynced: 'Jamais synchronisé',
		lastSynced: 'Dernière synchronisation : {when}',
		syncResult: (r: { created: number; updated: number; removed: number; skipped: number; pushed: number }) =>
			`${r.created} ${r.created < 2 ? 'nouvelle' : 'nouvelles'} · ${r.updated} ${r.updated < 2 ? 'mise' : 'mises'} à jour · ${r.removed} ${r.removed < 2 ? 'retirée' : 'retirées'} · ${r.skipped} hors filtre${r.pushed === 0 ? '' : ` · temps envoyé pour ${r.pushed}`}`,
		filterAssignedToMe: 'qui me sont assignées',
		filterAnyone: 'de tout le monde',
		filterSummary: 'Importe les issues {who}',
		filterSummaryExcept: 'Importe les issues {who}, sauf dans {columns}',
		saveFilter: 'Enregistrer le filtre',
		saveFilterTip: 'Enregistrer les issues à importer de ce Project',
		cancelFilterTip: 'Abandonner les modifications du filtre',
		editFilter: 'modifier',
		editFilterTip: 'Modifier les issues à importer : seulement les vôtres ou non, et les colonnes exclues',
		form: {
			threeSteps: 'Trois étapes : choisir, associer les champs et filtrer.',
			stepsLabel: 'Étapes',
			steps: { choose: 'Choisir un Project', map: 'Associer les champs', filter: 'Filtre' },
			chooseLegend: '1 · Choisissez un Project',
			project: 'Project',
			choosePlaceholder: 'Choisissez un Project…',
			byUrl: 'Absent de la liste ? Collez son URL',
			urlPlaceholder: 'https://github.com/orgs/…/projects/14',
			find: 'Rechercher',
			findTip: 'Rechercher le Project par son URL GitHub',
			inaccessibleBefore: 'Le token ne peut pas lire les Projects de {owners}. Avec un token classique, il faut la permission ',
			inaccessibleMiddle: ' (et ',
			inaccessibleAfter: ' pour écrire) ; avec un token à granularité fine, la permission d’organisation « Projects » dans chaque organisation.',
			mapLegend: '2 · Associez les champs',
			statusField: 'Colonnes du Kanban (champ single-select)',
			fieldWithOptions: '{name} ({count} {count|option|options})',
			estimateField: 'Estimation (champ numérique)',
			timeSpentField: 'Temps saisi (champ numérique)',
			doNotSync: 'Ne pas synchroniser',
			unit: 'Unité (estimation et temps)',
			filterLegend: '3 · Tâches à importer',
			cancelTip: 'Ne pas ajouter le Project (Esc)',
			saveTip: 'Commencer à suivre le Project avec ces champs et ce filtre'
		}
	},
	importFilter: {
		legend: 'Issues à importer comme tâches',
		onlyMine: 'Seulement celles qui me sont assignées',
		exclude: 'Ne pas importer celles qui sont dans :'
	},
	workflow: {
		title: 'Flux de travail',
		onStart: 'Au démarrage du chronomètre, passer à',
		onComplete: 'Une fois terminée, passer à',
		onReopen: 'À la réouverture, revenir à',
		doNotMove: 'Ne pas déplacer',
		priorityFrom: 'Priorité des issues d’après',
		noPriorityField: 'Ne pas utiliser (priorité dans Nexus seulement)',
		currentField: 'champ actuel',
		priorityOptionTip: '{name} : {level} (selon son ordre sur GitHub)',
		levels: { urgent: 'la plus prioritaire', high: 'haute', medium: 'moyenne', low: 'basse' },
		rounding: 'Temps sur GitHub : arrondir à',
		minDelta: 'et ne pas envoyer les écarts de moins de',
		minutes: '{count} min',
		alwaysPush: '0 min (toujours envoyer)',
		help: 'Planifier une tâche ne la déplace pas. Les changements de colonne et le temps sont envoyés à la mise en pause, quand la tâche est terminée et à la fermeture de l’app (jamais pendant que le chronomètre tourne), puis à chaque synchronisation s’il reste quelque chose en attente.'
	},
	rules: {
		title: 'Règles pour proposer le plan',
		help: 'Quelles tâches sont retenues avec « Proposer un plan », et dans quel ordre. Celles en retard ou restées d’un autre jour passent toujours en premier ; dans une même colonne, la priorité décide.',
		noColumns: 'Ajoutez un Project pour ordonner ses colonnes.',
		first: 'D’abord',
		firstTip: 'Proposer celles-ci avant les autres, dans l’ordre de la liste',
		normal: 'Normal',
		normalTip: 'Les proposer après les premières',
		never: 'Jamais',
		neverTip: 'Ne pas proposer de tâches de cette colonne',
		up: 'Monter « {column} »',
		ruleOf: 'Règle de la colonne {column}',
		unestimated: 'Proposer aussi les tâches à estimer',
		fallback: 'en les comptant pour',
		fallbackLabel: 'Durée supposée d’une tâche à estimer',
		fallbackInvalid: 'Indiquez une durée, comme 30m, 1h ou 1h30.'
	},
	blocks: {
		title: 'Blocs fixes',
		help: 'Le temps déjà pris chaque semaine (la daily, le déjeuner). Il est déduit de la capacité du jour, et les plans proposés en tiennent compte.',
		titlePlaceholder: 'Daily, déjeuner…',
		titleLabel: 'Nom du bloc',
		days: 'Jours de la semaine',
		from: 'De',
		to: 'À',
		add: 'Ajouter',
		addTip: 'Réserver ce temps chaque semaine',
		remove: 'Retirer « {title} »',
		timeInvalid: 'Indiquez l’heure de début et l’heure de fin (9:30, 1330). La fin doit être postérieure au début.',
		daysMissing: 'Choisissez au moins un jour de la semaine.',
		everyDay: 'tous les jours',
		workingDays: 'du lundi au vendredi'
	},
	inbox: {
		show: {
			title: 'Ce qui s’affiche',
			hideOthersDrafts: 'Masquer les brouillons des autres',
			hideOthersDraftsHelp: 'Les PR en brouillon qui ne sont pas les vôtres ne s’affichent pas et ne comptent pas dans l’Inbox ; elles apparaissent une fois prêtes pour la review. Les vôtres restent toujours visibles.',
			notifyUrgent: 'Notifier sur le bureau ce qui est urgent',
			notifyUrgentHelp: 'Quand quelqu’un vous mentionne ou vous demande une review. Uniquement pour les nouveautés, et jamais pendant que vous regardez l’Inbox.',
			notifyDescriptions: 'Notifier sur le bureau quand la description d’une tâche change',
			notifyDescriptionsHelp: 'Quand une autre personne modifie l’issue. La tâche reste signalée dans les listes jusqu’à ce que vous l’ouvriez.'
		},
		levels: {
			silent: { label: 'Silence', tip: 'Seulement si on vous mentionne ou vous demande une review' },
			releases: { label: 'Releases', tip: 'En plus, les releases publiées' },
			prs: { label: 'PR et releases', tip: 'En plus, les PR nouvelles et fusionnées' },
			all: { label: 'Tout', tip: 'En plus, les nouvelles issues' }
		},
		follows: {
			title: 'Dépôts que vous suivez',
			help: 'Choisissez des dépôts et le niveau de bruit de chacun dans l’Inbox GitHub.',
			levelLabel: 'Niveau de bruit de {repo}',
			levelTip: '{label} : {tip}',
			unfollow: 'Ne plus suivre {repo}',
			empty: 'Vous ne suivez aucun dépôt. Ce qui vous concerne (mentions, reviews, vos PR) arrive quand même.',
			repoPlaceholder: 'owner/repo',
			repoLabel: 'Dépôt à suivre',
			follow: 'Suivre',
			followTip: 'Suivre le dépôt avec « PR et releases »',
			alwaysArrive: 'Vos mentions et reviews arrivent toujours, quel que soit le niveau.'
		},
		searches: {
			title: 'Recherches enregistrées',
			help: 'Collez un filtre GitHub et enregistrez-le comme vue nommée ; elle apparaît dans la barre latérale.',
			edit: 'Modifier la recherche {name}',
			remove: 'Retirer la recherche {name}',
			new: 'Nouvelle recherche',
			editing: 'Modifier la recherche',
			queryPlaceholder: 'is:pr is:open review-requested:@me org:acme',
			queryLabel: 'Requête GitHub',
			namePlaceholder: 'Nom',
			nameLabel: 'Nom de la recherche',
			checking: 'Vérification sur GitHub…',
			validBefore: 'Filtre valide · ',
			validAfter: ' {count|résultat|résultats} actuellement',
			cancelTip: 'Quitter la modification',
			save: 'Enregistrer la recherche',
			saveTip: 'Enregistrer la recherche sous ce nom'
		}
	},
	reset: {
		title: 'Effacer toutes les données',
		text: 'Efface de cet ordinateur les tâches, le temps saisi, les plans, les Projects configurés, les vues enregistrées et les préférences, et supprime le token GitHub du trousseau. Ce qui est déjà sur GitHub n’est pas touché. Action irréversible.',
		open: 'Effacer toutes les données…',
		openTip: 'Demande confirmation avant d’effacer toutes les données de cet ordinateur',
		word: 'EFFACER',
		confirmBefore: 'Tapez ',
		confirmAfter: ' pour confirmer :',
		confirm: 'Tout effacer',
		confirming: 'Effacement…',
		confirmTip: 'Tout effacer et redémarrer l’app ; action irréversible',
		cancelTip: 'Ne rien effacer'
	}
};
