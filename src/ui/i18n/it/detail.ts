import type { Translation } from '../catalog';
import type { detail as es } from '../es/detail';

/** Task detail (drawer and full screen) and the date and estimate pickers it uses. */
export const detail: Translation<typeof es> = {
	notFound: 'Questa attività non esiste o è stata rimossa da Nexus.',
	header: {
		openOnGitHub: 'Apri su GitHub',
		openOnGitHubTip: 'Apri la issue nel browser (O)'
	},
	sync: {
		lead: 'Impossibile aggiornare #{number} da GitHub: ',
		savedCopy: 'Stai vedendo la copia delle {time}',
		onReconnect: 'Le tue modifiche verranno inviate al ritorno della connessione.'
	},
	actions: {
		pause: 'Pausa',
		pauseTip: 'Pausa: chiude il blocco di tempo in corso (Ctrl ↵)',
		track: 'Avvia timer',
		trackTip: 'Avvia timer: apre un blocco di tempo su questa attività e ferma l’eventuale timer già in funzione (Ctrl ↵)',
		planToday: 'Per oggi',
		planTodayTip: 'Aggiungi l’attività al piano di oggi (P)',
		plannedToday: '«{title}» nel piano di oggi'
	},
	props: {
		column: 'Colonna',
		priority: 'Priorità',
		estimate: 'Stima',
		dueDate: 'Scadenza',
		assignees: 'Assegnata a',
		labels: 'Etichette'
	},
	prs: {
		title: 'Pull request',
		link: 'Collega PR',
		linkTip: 'Scegli una delle tue PR recenti non collegate (di qualsiasi repo) per collegarla a questa issue: compare in «Development» e la chiude al merge',
		recent: 'PR recenti',
		loading: 'Ricerca delle tue PR recenti…',
		linkOneTip: 'Collega {pr} a questa issue',
		noRecent: 'Non hai PR recenti senza una issue collegata.',
		showAll: 'Mostra tutte ({count})',
		showAllTip: 'Vedi anche le tue PR che chiudono già un’altra issue',
		linkedElsewhere: 'già collegata',
		empty: 'Nessuna PR collegata.',
		linked: '{pr} collegata: compare in «Development» nella issue'
	},
	description: {
		title: 'Descrizione',
		copy: 'Copia markdown',
		copyTip: 'Copia la descrizione in markdown, così com’è scritta su GitHub (C)',
		copied: 'Markdown della descrizione copiato',
		nothingToCopy: 'Questa attività non ha una descrizione da copiare',
		loadFailed: 'Impossibile caricare da GitHub: {reason}',
		retryTip: 'Richiedi di nuovo a GitHub la descrizione e i commenti',
		empty: 'Nessuna descrizione.',
		showAll: 'Mostra tutto',
		showAllTip: 'Mostra la descrizione completa',
		showLess: 'Mostra meno',
		showLessTip: 'Riduci la descrizione'
	},
	comments: {
		title: 'Commenti',
		onlyRecent: 'Qui vedi i {count} più recenti; gli altri sono su GitHub.',
		someone: 'qualcuno',
		copyLabel: 'Copia il commento in markdown',
		copyTip: 'Copia questo commento in markdown',
		copied: 'Markdown del commento copiato',
		empty: 'Nessun commento.',
		placeholder: 'Scrivi un commento… (Markdown)',
		inputLabel: 'Commento',
		send: 'Commenta',
		sendTip: 'Pubblica il commento nella issue di GitHub (Ctrl ↵)',
		offline: 'Commento non pubblicato: nessuna connessione. Il testo è ancora qui.',
		failed: 'Commento non pubblicato: {reason}'
	},
	copyFailed: 'Impossibile copiare negli appunti',
	time: {
		title: 'Tempo',
		total: 'Tempo totale',
		history: 'Cronologia',
		blocks: (n) => (n === 1 ? '1 blocco' : `${n} blocchi`),
		log: 'Registra',
		logShowTip: 'Registra tempo a mano: una durata (45, 1h30) o un blocco con orari esatti (I)',
		logHideTip: 'Nascondi i moduli per registrare tempo (I)',
		running: 'Timer in funzione',
		inThisBlock: 'in questo blocco',
		vsEstimate: '{percent}% della stima ({estimate})',
		over: ' · {over} in più',
		quickTip: 'Registra un blocco di {duration} che termina ora',
		logged: 'Tempo registrato su «{title}»: {duration}'
	},
	quickLog: {
		title: 'Registra',
		presetTip: 'Imposta {duration}; poi «Registra» lo salva',
		durationLabel: 'Tempo da registrare',
		day: 'Giorno',
		add: 'Registra',
		addTip: 'Salva un blocco con questo tempo: oggi termina ora; in un altro giorno inizia dove finisce il tempo già registrato (o alle 09:00)',
		durationInvalid: 'scrivi quanto tempo, ad es. 45, 1h o 1h30'
	},
	block: {
		exactHours: 'Con orari esatti',
		day: 'Giorno del blocco',
		startLabel: 'Ora di inizio del blocco',
		endLabel: 'Ora di fine del blocco',
		notePlaceholder: 'nota',
		noteLabel: 'Nota del blocco',
		add: 'Aggiungi',
		addTip: 'Aggiungi questo blocco al tempo registrato dell’attività',
		rangeInvalid: 'indica l’ora di inizio e di fine, ad es. 9:00 e 10:30'
	},
	history: {
		today: 'Oggi',
		yesterday: 'Ieri',
		running: 'in corso',
		sourceTimer: 'timer',
		sourceManual: 'manuale',
		startLabel: 'Ora di inizio',
		endLabel: 'Ora di fine',
		noteLabel: 'Nota',
		save: 'Salva',
		saveTip: 'Salva il blocco corretto',
		cancelTip: 'Scarta le modifiche al blocco',
		edit: 'Correggi',
		editTip: 'Correggi il giorno, gli orari o la nota di questo blocco',
		delete: 'Elimina',
		deleteTip: 'Elimina questo blocco di tempo (puoi annullare)',
		empty: 'Nessun tempo registrato. Avvia il timer o usa +15m, +30m…'
	},
	footer: {
		editedNow: 'Modificata proprio ora',
		editedAgo: 'Ultima modifica {age} fa',
		complete: 'Completa',
		completeTip: 'Segna l’attività come fatta: esce da «Da fare», resta barrata nel piano e il suo timer si ferma. Non chiude la issue su GitHub (X)',
		reopen: 'Riapri',
		reopenTip: 'Riapri: l’attività torna in «Da fare» (X)'
	},
	drawer: {
		label: 'Dettaglio dell’attività',
		position: '{position} di {total}',
		prevLabel: 'Attività precedente (K)',
		prevTip: 'Attività precedente della lista (K)',
		nextLabel: 'Attività successiva (J)',
		nextTip: 'Attività successiva della lista (J)',
		expandLabel: 'Schermo intero (F)',
		expandTip: 'Apri il dettaglio a schermo intero (F)',
		closeLabel: 'Chiudi (Esc)',
		closeTip: 'Chiudi il dettaglio (Esc)',
		hintOther: 'altra attività',
		hintScroll: 'scorri',
		hintTimer: 'timer',
		hintComplete: 'completa',
		hintFull: 'schermo intero',
		hintClose: 'chiudi'
	},
	fullScreen: {
		back: 'Indietro',
		backTip: 'Esci dallo schermo intero e torna dov’eri (Esc)',
		collapseLabel: 'Torna al pannello (F)',
		collapseTip: 'Torna al pannello o alla schermata precedente (F)'
	},
	datePicker: {
		day: 'Giorno',
		noDate: 'Nessuna data',
		today: 'Oggi',
		yesterday: 'Ieri',
		prevDay: 'Giorno precedente',
		nextDay: 'Giorno successivo',
		openTip: 'Scegli il giorno in un calendario',
		calendarLabel: 'Scegli il giorno',
		prevMonth: 'Mese precedente',
		nextMonth: 'Mese successivo',
		/** Monday-first weekday initials, comma separated. */
		weekdays: 'L,Ma,Me,G,V,S,D',
		clear: 'Rimuovi',
		clearTip: 'Rimuovi la data',
		pickToday: 'Oggi',
		pickTodayTip: 'Scegli oggi'
	},
	estimatePicker: {
		label: 'Stima: {value}',
		tip: 'Cambia la stima (e)',
		popoverLabel: 'Scegli la stima',
		presetTip: 'Imposta la stima a {duration} (i valori rapidi si cambiano in Impostazioni)',
		hours: 'Ore',
		hoursUnit: 'h',
		minutes: 'Minuti',
		minutesUnit: 'm',
		apply: 'Imposta',
		applyTip: 'Imposta la stima con le ore e i minuti inseriti',
		clear: 'Da stimare',
		clearTip: 'Lascia l’attività senza stima: non conta nella capacità del giorno'
	}
};
