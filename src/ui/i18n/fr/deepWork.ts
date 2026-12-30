import type { Translation } from '../catalog';
import type { deepWork as es } from '../es/deepWork';

/** Deep Work: the full-window session and its scripts in Settings. */
export const deepWork: Translation<typeof es> = {
	name: 'Deep Work',
	intro: 'Rien que cette tâche à l’écran, sans notifications de l’Inbox jusqu’à la fin du temps imparti. Pour combien de temps ?',
	minutes: '{minutes} min',
	startTip: 'Commencer une session de {minutes} minutes et chronométrer la tâche',
	stop: 'Arrêter avant la fin',
	stopTip: 'Terminer la session maintenant. Le chronomètre continue',
	finished: 'Les {minutes} minutes sont écoulées. Le chronomètre continue : enchaînez une autre session, arrêtez-le pour faire une pause ou revenez à l’app.',
	pause: 'Arrêter et faire une pause',
	pauseTip: 'Arrêter le chronomètre et sortir',
	leave: 'Sortir',
	leaveTip: 'Revenir à l’app sans toucher au chronomètre (Esc)',
	notification: 'Session de {minutes} minutes terminée',
	hookFailed: 'Le script de Deep Work n’a pas pu s’exécuter : {error}',
	open: 'Deep Work',
	openTip: 'Travailler uniquement sur cette tâche, en pleine fenêtre et avec un compte à rebours (D)',
	settings: {
		title: 'Scripts de Deep Work',
		help: 'Nexus exécute ces scripts, que vous écrivez, au début et à la fin d’une session : pour couper le chat, changer votre statut ou appeler un webhook avec curl. Créez-les dans ce dossier avec le droit d’exécution :',
		found: 'prêt',
		missing: 'absent ou non exécutable',
		variables: 'Ils reçoivent NEXUS_TASK_TITLE, NEXUS_TASK_REFERENCE et NEXUS_MINUTES comme variables d’environnement.'
	}
};
