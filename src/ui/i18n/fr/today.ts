import type { Translation } from '../catalog';
import type { today as es } from '../es/today';

/** The «Hoy» screen: day plan, capacity, proposal, pending tasks and their rows. */
export const today: Translation<typeof es> = {
	status: {
		opening: 'ouverture de la base de données…',
		noDatabase: 'pas de base de données : {message}',
		loaded: (isToday: boolean, date: string, count: number, capacity: string) =>
			`${isToday ? 'aujourd’hui ' : ''}${date} · ${count} ${count < 2 ? 'tâche' : 'tâches'} · ${capacity} de capacité`
	},
	dayLabel: {
		today: 'aujourd’hui',
		other: 'ce jour-là'
	},
	header: {
		today: 'Aujourd’hui',
		day: 'Jour',
		prevTip: 'Voir le plan du jour précédent (←)',
		prev: 'Jour précédent',
		todayTip: 'Revenir au plan d’aujourd’hui',
		todayButton: 'aujourd’hui',
		nextTip: 'Voir le plan du jour suivant (→)',
		next: 'Jour suivant'
	},
	propose: {
		button: 'Proposer un plan',
		tip: 'Propose les tâches qui tiennent dans la capacité du jour selon leur colonne et leur estimation ; vous acceptez ou refusez ensuite'
	},
	sync: {
		savedCopy: 'Données enregistrées à {time}',
		onReconnect: 'Le temps saisi sera envoyé au retour de la connexion ; le reste fonctionne hors ligne.'
	},
	capacity: {
		planned: 'Planifié',
		capacity: 'Capacité',
		input: 'Capacité du jour en heures (c)',
		hoursUnit: 'h',
		reserved: 'Réservé',
		reservedTip: 'Blocs fixes de ce jour : {blocks}. Ils sont déduits de la capacité et se modifient dans Paramètres › Préférences',
		tracked: 'Saisi {day}',
		overload: '{amount} en trop',
		remaining: 'Encore {amount} de libre'
	},
	proposal: {
		title: 'Plan proposé',
		nothingFits: 'Aucune tâche estimée ne tient dans le temps qui reste ce jour-là.',
		summary: 'Tâches retenues : {count} ; il resterait {remaining} de libre.',
		doesNotFit: 'ne tient pas',
		accept: 'Accepter',
		acceptTip: 'Ajouter les tâches proposées au plan du jour',
		discard: 'Refuser',
		discardTip: 'Refuser la proposition sans modifier le plan'
	},
	plan: {
		title: 'Plan du jour',
		count: (n: number) => (n < 2 ? `${n} tâche` : `${n} tâches`),
		reorder: 'Réordonner',
		emptyTitle: 'Votre journée n’a pas encore de plan',
		emptyHint: 'Appuyez sur P sur une tâche de la section À faire, ou laissez Nexus proposer un plan qui tienne dans vos {capacity}.',
		addTask: 'Ajouter une tâche',
		addTaskTip: 'Taper le numéro d’une issue ou le titre d’une tâche pour l’ajouter au plan',
		remove: 'Retirer du plan (P)',
		removeTip: 'Retirer du plan de ce jour ; la tâche reste dans À faire (P)'
	},
	columns: {
		task: 'Tâche',
		id: 'ID',
		column: 'Colonne',
		pr: 'PR',
		estimated: 'Estimé',
		tracked: 'Saisi'
	},
	pending: {
		title: 'À faire',
		count: '{count} {count|ouverte non planifiée|ouvertes non planifiées}',
		newPlaceholder: 'Nouvelle tâche à faire… tapez le titre et appuyez sur Entrée',
		newLabel: 'Nouvelle tâche à faire',
		plan: '+ jour',
		planTip: 'Planifier pour ce jour (P)',
		empty: 'Aucune tâche à faire en dehors du plan. Tapez ci-dessus pour en ajouter une.'
	},
	shortcuts: {
		move: 'se déplacer',
		detail: 'détail',
		timer: 'chronomètre',
		complete: 'terminer',
		plan: 'planifier / retirer',
		estimate: 'estimer',
		log: 'saisir'
	},
	completed: 'Terminée (x)',
	row: {
		local: 'locale',
		openDetail: '{title} · ouvrir le détail',
		comments: '{count} {count|commentaire|commentaires} sur GitHub',
		estimated: 'estimé',
		untracked: 'rien saisi',
		tracked: 'saisi',
		trackedTip: (day: string, total: string | null) => `Saisi ${day}${total === null ? '' : ` · ${total} au total`}`,
		timerPauseTip: 'Mettre en pause le chronomètre de cette tâche (Ctrl .)',
		timerStartTip: 'Chronométrer cette tâche ; arrête le chronomètre éventuellement en cours (Ctrl ↵)',
		timerPause: 'Mettre en pause',
		timerStart: 'Démarrer le chronomètre',
		logMenu: {
			button: 'Saisir du temps (I)',
			buttonTip: 'Saisir du temps : +15 min, +30 min, +1 h ou une autre durée (I)',
			label: 'Saisir du temps',
			presetTip: 'Saisir {amount} se terminant maintenant',
			preset: (minutes: number) => (minutes === 60 ? '+1 h' : `+${minutes} min`),
			other: 'Autre durée…',
			otherTip: 'Taper la durée : 45, 1h, 1h30',
			otherPlaceholder: '45, 1h, 1h30',
			otherLabel: 'Temps à saisir',
			otherInvalid: 'Utilisez 1h, 90m ou 1h30m'
		}
	},
	planAdd: {
		placeholder: 'Ajouter au plan… #numéro d’issue ou titre, puis Entrée',
		label: 'Ajouter au plan par numéro d’issue ou titre',
		planTip: 'Planifier cette tâche pour ce jour',
		createTip: 'Créer une tâche locale avec ce titre et la planifier',
		create: 'Créer la tâche « {title} »',
		newLocal: 'nouvelle, locale',
		alreadyPlanned: '{ref} est déjà dans le plan',
		notImported: 'Aucune tâche ouverte pour l’issue {ref}. Synchronisez le Project ou vérifiez le numéro.'
	},
	density: {
		label: 'Densité de la liste',
		compact: 'Compacte',
		compactTip: 'Une ligne par tâche ; l’écran en affiche davantage (V D)',
		comfortable: 'Aérée',
		comfortableTip: 'Deux lignes avec dépôt, labels, PR et checks (V D)'
	}
};
