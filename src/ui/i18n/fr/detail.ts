import type { Translation } from '../catalog';
import type { detail as es } from '../es/detail';

/** Task detail (drawer and full screen) and the date and estimate pickers it uses. */
export const detail: Translation<typeof es> = {
	notFound: 'Cette tâche n’existe pas ou a été retirée de Nexus.',
	header: {
		openOnGitHub: 'Ouvrir sur GitHub',
		openOnGitHubTip: 'Ouvrir l’issue dans le navigateur (O)'
	},
	sync: {
		lead: 'Impossible d’actualiser #{number} depuis GitHub : ',
		savedCopy: 'Vous voyez la copie de {time}',
		onReconnect: 'Vos modifications seront envoyées au retour de la connexion.'
	},
	actions: {
		pause: 'Pause',
		pauseTip: 'Mettre en pause : clôt le bloc de temps en cours (Ctrl ↵)',
		track: 'Chronométrer',
		trackTip: 'Chronométrer : ouvre un bloc de temps sur cette tâche et arrête le chronomètre éventuellement en cours (Ctrl ↵)',
		planToday: 'Pour aujourd’hui',
		planTodayTip: 'Ajouter la tâche au plan d’aujourd’hui (P)',
		plannedToday: '« {title} » dans le plan d’aujourd’hui'
	},
	props: {
		column: 'Colonne',
		priority: 'Priorité',
		estimate: 'Estimation',
		dueDate: 'Échéance',
		assignees: 'Assignée à',
		labels: 'Labels'
	},
	prs: {
		title: 'Pull requests',
		link: 'Lier une PR',
		linkTip: 'Choisir une de vos PR récentes non liées (de n’importe quel dépôt) pour la lier à cette issue : elle apparaît dans « Development » et ferme l’issue à la fusion',
		recent: 'PR récentes',
		loading: 'Recherche de vos PR récentes…',
		linkOneTip: 'Lier {pr} à cette issue',
		noRecent: 'Vous n’avez pas de PR récente qui ne soit déjà liée à une issue.',
		showAll: 'Tout afficher ({count})',
		showAllTip: 'Voir aussi vos PR qui ferment déjà une autre issue',
		linkedElsewhere: 'déjà liée',
		empty: 'Aucune PR liée.',
		linked: '{pr} liée : elle apparaît dans la section « Development » sur GitHub'
	},
	description: {
		title: 'Description',
		copy: 'Copier le Markdown',
		copyTip: 'Copier la description en Markdown, telle qu’elle est écrite sur GitHub (C)',
		copied: 'Markdown de la description copié',
		nothingToCopy: 'Cette tâche n’a pas de description à copier',
		loadFailed: 'Chargement depuis GitHub impossible : {reason}',
		retryTip: 'Redemander la description et les commentaires à GitHub',
		empty: 'Aucune description.',
		showAll: 'Tout afficher',
		showAllTip: 'Afficher la description en entier',
		showLess: 'Afficher moins',
		showLessTip: 'Réduire la description'
	},
	comments: {
		title: 'Commentaires',
		onlyRecent: 'Seuls les {count} plus récents sont affichés ; les autres sont sur GitHub.',
		someone: 'quelqu’un',
		copyLabel: 'Copier le commentaire en Markdown',
		copyTip: 'Copier ce commentaire en Markdown',
		copied: 'Markdown du commentaire copié',
		empty: 'Aucun commentaire.',
		placeholder: 'Écrivez un commentaire… (Markdown)',
		inputLabel: 'Commentaire',
		send: 'Commenter',
		sendTip: 'Publier le commentaire dans l’issue GitHub (Ctrl ↵)',
		offline: 'Publication impossible : pas de connexion. Votre texte est toujours là.',
		failed: 'Publication impossible : {reason}'
	},
	copyFailed: 'Impossible de copier dans le presse-papiers',
	time: {
		title: 'Temps',
		total: 'Temps total',
		history: 'Historique',
		blocks: (n: number) => (n < 2 ? `${n} bloc` : `${n} blocs`),
		log: 'Saisir',
		logShowTip: 'Saisir du temps à la main : une durée (45, 1h30) ou un bloc avec des heures précises (I)',
		logHideTip: 'Masquer les formulaires de saisie du temps (I)',
		running: 'Chronomètre en cours',
		inThisBlock: 'dans ce bloc',
		vsEstimate: '{percent} % des {estimate} estimées',
		over: ' · {over} en trop',
		quickTip: 'Saisir {duration} se terminant maintenant',
		logged: 'Temps saisi sur « {title} » : {duration}'
	},
	quickLog: {
		title: 'Saisir',
		presetTip: 'Mettre {duration} ; « Saisir » l’enregistre ensuite',
		durationLabel: 'Temps à saisir',
		day: 'Jour',
		add: 'Saisir',
		addTip: 'Enregistre un bloc de cette durée : aujourd’hui, il se termine maintenant ; un autre jour, il commence à la fin du temps déjà saisi ce jour-là (ou à 09:00)',
		durationInvalid: 'indiquez une durée, p. ex. 45, 1h ou 1h30'
	},
	block: {
		exactHours: 'Avec des heures précises',
		day: 'Jour du bloc',
		startLabel: 'Heure de début du bloc',
		endLabel: 'Heure de fin du bloc',
		notePlaceholder: 'note',
		noteLabel: 'Note du bloc',
		add: 'Ajouter',
		addTip: 'Ajouter ce bloc au temps saisi sur la tâche',
		rangeInvalid: 'indiquez l’heure de début et de fin, p. ex. 9:00 et 10:30'
	},
	history: {
		today: 'Aujourd’hui',
		yesterday: 'Hier',
		running: 'en cours',
		sourceTimer: 'chronomètre',
		sourceManual: 'manuel',
		startLabel: 'Heure de début',
		endLabel: 'Heure de fin',
		noteLabel: 'Note',
		save: 'Enregistrer',
		saveTip: 'Enregistrer le bloc corrigé',
		cancelTip: 'Abandonner les modifications du bloc',
		edit: 'Corriger',
		editTip: 'Corriger le jour, les heures ou la note de ce bloc',
		delete: 'Supprimer',
		deleteTip: 'Supprimer ce bloc de temps (annulable)',
		empty: 'Aucun temps saisi. Lancez le chronomètre ou utilisez +15m, +30m…'
	},
	footer: {
		editedNow: 'Modifiée à l’instant',
		editedAgo: 'Dernière modification il y a {age}',
		complete: 'Terminer',
		completeTip: 'Marque la tâche comme terminée : elle quitte À faire, reste barrée dans le plan et son chronomètre s’arrête. Ne ferme pas l’issue sur GitHub (X)',
		reopen: 'Rouvrir',
		reopenTip: 'Rouvrir : la tâche revient dans À faire (X)'
	},
	drawer: {
		label: 'Détail de la tâche',
		position: '{position} sur {total}',
		prevLabel: 'Tâche précédente (K)',
		prevTip: 'Tâche précédente de la liste (K)',
		nextLabel: 'Tâche suivante (J)',
		nextTip: 'Tâche suivante de la liste (J)',
		expandLabel: 'Plein écran (F)',
		expandTip: 'Ouvrir le détail en plein écran (F)',
		closeLabel: 'Fermer (Esc)',
		closeTip: 'Fermer le détail (Esc)',
		hintOther: 'autre tâche',
		hintScroll: 'défiler',
		hintTimer: 'chronomètre',
		hintComplete: 'terminer',
		hintFull: 'plein écran',
		hintClose: 'fermer'
	},
	fullScreen: {
		back: 'Retour',
		backTip: 'Quitter le plein écran et revenir où vous étiez (Esc)',
		collapseLabel: 'Revenir au panneau (F)',
		collapseTip: 'Revenir au panneau ou à l’écran précédent (F)'
	},
	datePicker: {
		day: 'Jour',
		noDate: 'Sans date',
		today: 'Aujourd’hui',
		yesterday: 'Hier',
		prevDay: 'Jour précédent',
		nextDay: 'Jour suivant',
		openTip: 'Choisir le jour dans un calendrier',
		calendarLabel: 'Choisir un jour',
		prevMonth: 'Mois précédent',
		nextMonth: 'Mois suivant',
		/** Monday-first, comma separated. Two letters tell mardi from mercredi where only some days are listed. */
		weekdays: 'L,Ma,Me,J,V,S,D',
		clear: 'Effacer',
		clearTip: 'Effacer la date',
		pickToday: 'Aujourd’hui',
		pickTodayTip: 'Choisir aujourd’hui'
	},
	estimatePicker: {
		label: 'Estimation : {value}',
		tip: 'Modifier l’estimation (e)',
		popoverLabel: 'Choisir une estimation',
		presetTip: 'Estimer à {duration} (ces durées se modifient dans Paramètres)',
		hours: 'Heures',
		hoursUnit: 'h',
		minutes: 'Minutes',
		minutesUnit: 'm',
		apply: 'Valider',
		applyTip: 'Appliquer l’estimation avec les heures et les minutes indiquées',
		clear: 'À estimer',
		clearTip: 'Laisser la tâche sans estimation : elle ne compte pas dans la capacité du jour'
	}
};
