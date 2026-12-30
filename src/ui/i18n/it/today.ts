import type { Translation } from '../catalog';
import type { today as es } from '../es/today';

/** The «Oggi» screen: day plan, capacity, proposal, pending tasks and their rows. */
export const today: Translation<typeof es> = {
	status: {
		opening: 'apertura del database…',
		noDatabase: 'database non disponibile: {message}',
		loaded: (isToday, date, count, capacity) => `${isToday ? 'oggi ' : ''}${date} · ${count} attività · ${capacity} di capacità`
	},
	dayLabel: {
		today: 'oggi',
		other: 'quel giorno'
	},
	header: {
		today: 'Oggi',
		day: 'Giorno',
		prevTip: 'Vedi il piano del giorno precedente (←)',
		prev: 'Giorno precedente',
		todayTip: 'Torna al piano di oggi',
		todayButton: 'oggi',
		nextTip: 'Vedi il piano del giorno successivo (→)',
		next: 'Giorno successivo'
	},
	propose: {
		button: 'Proponi piano',
		tip: 'Propone le attività che rientrano nella capacità del giorno in base a colonna e stima; poi accetti o scarti la proposta'
	},
	sync: {
		savedCopy: 'Questi sono i dati salvati alle {time}',
		onReconnect: 'Il tempo registrato viene inviato al ritorno della connessione; il resto funziona offline.'
	},
	capacity: {
		planned: 'Pianificato',
		capacity: 'Capacità',
		input: 'Capacità del giorno in ore (c)',
		hoursUnit: 'h',
		reserved: 'Riservato',
		reservedTip: 'Blocchi fissi di questo giorno: {blocks}. Vengono sottratti dalla capacità e si cambiano in Impostazioni › Preferenze',
		tracked: 'Registrato {day}',
		overload: '{amount} di troppo',
		remaining: 'C’è spazio per {amount}'
	},
	proposal: {
		title: 'Proposta di piano',
		nothingFits: 'Nessuna attività stimata rientra in ciò che resta del giorno.',
		summary: 'Attività proposte: {count}. Tempo libero rimanente: {remaining}.',
		doesNotFit: 'non ci sta',
		accept: 'Accetta',
		acceptTip: 'Aggiungi le attività proposte al piano del giorno',
		discard: 'Scarta',
		discardTip: 'Scarta la proposta senza cambiare il piano'
	},
	plan: {
		title: 'Piano del giorno',
		count: (n) => `${n} attività`,
		reorder: 'Riordina',
		emptyTitle: 'La tua giornata non ha ancora un piano',
		emptyHint: 'Premi P su un’attività in «Da fare» o lascia che Nexus proponga un piano adatto alla tua capacità ({capacity}).',
		addTask: 'Aggiungi attività',
		addTaskTip: 'Scrivi il numero di una issue o il titolo di un’attività per aggiungerla al piano',
		remove: 'Togli dal piano (P)',
		removeTip: 'Togli dal piano di questo giorno; l’attività resta in «Da fare» (P)'
	},
	columns: {
		task: 'Attività',
		id: 'ID',
		column: 'Colonna',
		pr: 'PR',
		estimated: 'Stima',
		tracked: 'Registrato'
	},
	pending: {
		title: 'Da fare',
		count: 'Aperte e non pianificate: {count}',
		newPlaceholder: 'Nuova attività da fare… scrivi il titolo e premi Invio',
		newLabel: 'Nuova attività da fare',
		plan: '+ giorno',
		planTip: 'Pianifica per questo giorno (P)',
		empty: 'Non ci sono attività da fare fuori dal piano. Scrivi qui sopra per aggiungerne una.'
	},
	shortcuts: {
		move: 'naviga',
		detail: 'dettaglio',
		timer: 'timer',
		complete: 'completa',
		plan: 'pianifica / togli',
		estimate: 'stima',
		log: 'registra'
	},
	completed: 'Completata (x)',
	row: {
		local: 'locale',
		openDetail: '{title} · apri il dettaglio',
		comments: 'Commenti su GitHub: {count}',
		estimated: 'stima',
		untracked: 'non registrato',
		tracked: 'registrato',
		trackedTip: (day, total) => `Registrato ${day}${total === null ? '' : ` · ${total} in totale`}`,
		timerPauseTip: 'Metti in pausa il timer di questa attività (Ctrl .)',
		timerStartTip: 'Avvia il timer di questa attività; ferma quello eventualmente in funzione (Ctrl ↵)',
		timerPause: 'Metti in pausa il timer',
		timerStart: 'Avvia timer',
		logMenu: {
			button: 'Registra tempo (I)',
			buttonTip: 'Registra tempo: +15 min, +30 min, +1 h o un’altra durata (I)',
			label: 'Registra tempo',
			presetTip: 'Registra {amount} con fine adesso',
			preset: (minutes) => (minutes === 60 ? '+1 h' : `+${minutes} min`),
			other: 'Altra durata…',
			otherTip: 'Scrivi quanto: 45, 1h, 1h30',
			otherPlaceholder: '45, 1h, 1h30',
			otherLabel: 'Tempo da registrare',
			otherInvalid: 'Usa 1h, 90m o 1h30m'
		}
	},
	planAdd: {
		placeholder: 'Aggiungi al piano… #numero della issue o titolo, poi Invio',
		label: 'Aggiungi al piano per numero della issue o titolo',
		planTip: 'Pianifica questa attività per il giorno',
		createTip: 'Crea un’attività locale con questo titolo e pianificala',
		create: 'Crea attività «{title}»',
		newLocal: 'nuova locale',
		alreadyPlanned: '{ref} è già nel piano',
		notImported: 'Nessuna attività aperta corrisponde alla issue {ref}. Sincronizza il Project o controlla il numero.'
	},
	density: {
		label: 'Densità della lista',
		compact: 'Compatta',
		compactTip: 'Una riga per attività; ne entrano di più sullo schermo (V D)',
		comfortable: 'Comoda',
		comfortableTip: 'Due righe con repo, etichette, PR e check (V D)'
	}
};
