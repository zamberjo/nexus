import type { Translation } from '../catalog';
import type { deepWork as es } from '../es/deepWork';

/** Deep Work: the full-window session and its scripts in Settings. */
export const deepWork: Translation<typeof es> = {
	name: 'Deep Work',
	intro: 'Solo questa attività sullo schermo e nessuna notifica dell’Inbox fino allo scadere del tempo. Quanto vuoi che duri?',
	minutes: '{minutes} min',
	startTip: 'Inizia una sessione di {minutes} minuti e avvia il timer dell’attività',
	stop: 'Termina prima',
	stopTip: 'Termina subito la sessione. Il timer resta in funzione',
	finished: 'Sono passati i {minutes} minuti. Il timer è ancora in funzione: fai un’altra sessione, fermalo per riposare o torna all’app.',
	pause: 'Ferma e riposa',
	pauseTip: 'Ferma il timer ed esci',
	leave: 'Esci',
	leaveTip: 'Torna all’app senza toccare il timer (Esc)',
	notification: 'Sessione di {minutes} minuti terminata',
	hookFailed: 'Impossibile eseguire lo script di Deep Work: {error}',
	open: 'Deep Work',
	openTip: 'Lavora solo su questa attività, a tutta finestra e con il conto alla rovescia (D)',
	settings: {
		title: 'Script di Deep Work',
		help: 'Nexus esegue questi tuoi script all’inizio e alla fine di una sessione, per silenziare la chat, cambiare il tuo stato o chiamare un webhook con curl. Creali in questa cartella con il permesso di esecuzione:',
		found: 'pronto',
		missing: 'non esiste o non è eseguibile',
		variables: 'Ricevono NEXUS_TASK_TITLE, NEXUS_TASK_REFERENCE e NEXUS_MINUTES come variabili d’ambiente.'
	}
};
