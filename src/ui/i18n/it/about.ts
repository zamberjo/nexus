import type { Translation } from '../catalog';
import type { about as es } from '../es/about';

/** «About» dialog. */
export const about: Translation<typeof es> = {
	title: 'Informazioni su Nexus',
	tagline: 'Agenda quotidiana e timer per il tuo lavoro su GitHub.',
	open: 'Informazioni su Nexus',
	openTip: 'Versione installata, novità e dati per segnalare un problema',
	close: 'Chiudi',
	closeTip: 'Chiudi (Esc)',
	version: 'Versione {version}',
	development: 'sviluppo',
	commitTip: 'Vedi su GitHub il commit {commit} da cui è stata compilata',
	news: 'Cosa c’è di nuovo',
	newsDate: 'uscita: {date}',
	noNews: 'Il registro delle modifiche non riporta questa versione.',
	previous: 'Versioni precedenti',
	previousTip: 'Vedi anche le novità delle versioni precedenti',
	kind: {
		feat: 'Novità',
		fix: 'Correzioni',
		perf: 'Prestazioni',
		refactor: 'Modifiche interne',
		other: 'Altro'
	},
	dependencies: (n) => (n === 1 ? '1 dipendenza aggiornata' : `${n} dipendenze aggiornate`),
	author: 'Creato da',
	authorTip: 'Apri {url} nel browser',
	license: 'Software libero con licenza {license}, senza garanzia',
	licenseTip: 'Leggi la licenza su GitHub: puoi usarlo, modificarlo e condividerlo, con il codice aperto',
	details: {
		title: 'Dati tecnici',
		system: 'Sistema',
		package: 'Pacchetto',
		commit: 'Commit',
		webview: 'WebView',
		tauri: 'Tauri',
		sqlite: 'SQLite',
		dataFolder: 'I tuoi dati'
	},
	copy: 'Copia dati',
	copyTip: 'Copia la versione e i dati tecnici, da incollare in una segnalazione',
	copied: 'Dati copiati',
	copyFailed: 'Impossibile copiare negli appunti',
	repository: 'Codice',
	repositoryTip: 'Apri il repository su GitHub',
	report: 'Segnala un problema',
	reportTip: 'Apri una nuova issue su GitHub con la versione e il sistema già compilati',
	check: 'Cerca aggiornamenti',
	checkTip: 'Chiedi a GitHub se c’è una nuova versione',
	checking: 'Ricerca in corso…',
	upToDate: 'Hai l’ultima versione.',
	checkFailed: 'Controllo non riuscito: {error}',
	available: 'Vedi la versione {version}',
	availableTip: 'Vedi le novità della nuova versione e installala'
};
