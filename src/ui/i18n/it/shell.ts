import type { Translation } from '../catalog';
import type { shell as es } from '../es/shell';

/** The app shell and what every screen shares: sidebar, top bar, palette, shortcuts help, toasts, timer, idle prompt, tray and error messages. */
export const shell: Translation<typeof es> = {
	appName: 'Nexus',
	/** Reference shown for a task that has no GitHub issue. */
	localReference: 'locale',
	sidebar: {
		expand: 'Espandi barra laterale (Ctrl B)',
		collapse: 'Comprimi barra laterale (Ctrl B)',
		toggleTip: 'Nascondi o mostra la barra laterale (Ctrl B)',
		searchTip: 'Cerca attività o esegui comandi (Ctrl K)',
		searchAria: 'Cerca o esegui (Ctrl K)',
		search: 'Cerca o esegui…',
		accountConnected: 'GitHub collegato',
		accountDisconnected: 'GitHub non collegato'
	},
	nav: {
		today: 'Oggi',
		todayTip: 'Oggi (Alt 1)',
		week: 'Settimana',
		weekTip: 'Pianifica la settimana o lo sprint (Alt 6)',
		inbox: 'Attività',
		inboxTip: 'Attività (Alt 2)',
		github: 'Inbox',
		githubTip: 'Inbox di GitHub: cosa ti chiedono, le tue PR e ciò che segui (Alt 4)',
		githubCountsTip: (urgent, unread) => `Inbox · ${urgent} ${urgent === 1 ? 'urgente' : 'urgenti'} · ${unread} da leggere (Alt 4)`,
		githubUrgentAria: 'Inbox, urgenti: {count}',
		githubGroupTip: 'Vedi solo «{title}» ({number})',
		unestimated: 'Da stimare',
		unestimatedTip: 'Stima le tue attività senza stima (Alt 5)',
		unestimatedCountTip: 'Le tue attività da stimare: {count}. Non contano nella capacità del giorno (Alt 5)',
		projects: 'Projects',
		kanban: 'Kanban',
		kanbanTip: 'Kanban (Alt 3)',
		projectTip: 'Kanban di {owner} · {title}',
		savedSearches: 'Ricerche salvate',
		newSearch: 'Nuova ricerca salvata',
		newSearchTip: 'Nuova ricerca salvata (in Impostazioni)',
		savedSearchTip: 'Ricerca salvata «{name}»: {query}',
		savedViews: 'Viste salvate',
		savedViewTip: 'Vista salvata «{name}»',
		deleteViewTip: 'Elimina questa vista salvata (le attività non vengono toccate)',
		deleteViewAria: 'Elimina la vista {name}',
		viewDeleted: 'Vista «{name}» eliminata',
		settings: 'Impostazioni',
		settingsTip: 'Impostazioni (Ctrl ,)'
	},
	update: {
		notice: 'Nuova versione',
		noticeTip: 'Nexus {version} è disponibile: vedi le novità e aggiorna',
		title: 'Nexus {version} è disponibile',
		noNotes: 'Questa versione non ha note.',
		how: 'Nexus scarica il programma di installazione, verifica che sia quello pubblicato da GitHub e lo installa. Il sistema ti chiederà il permesso. I tuoi dati vengono conservati.',
		manual: 'Questa installazione non si può aggiornare dall’app: scarica il file dalla pagina della versione.',
		install: 'Scarica e installa',
		installTip: 'Scarica questa versione e installala',
		downloading: 'Download in corso…',
		installing: 'Installazione in corso… Se il sistema ti chiede la password, inseriscila per continuare.',
		percent: '{percent}%',
		progressLabel: 'Avanzamento dell’aggiornamento',
		installed: 'La nuova versione è installata. Esci da Nexus e riaprilo: fino ad allora resta in esecuzione quella precedente, anche se chiudi la finestra.',
		opened: 'Il programma di installazione è aperto. Quando ha finito, esci da Nexus e riaprilo: fino ad allora resta in esecuzione la versione precedente, anche se chiudi la finestra.',
		quit: 'Esci da Nexus',
		quitTip: 'Ferma il timer se previsto, sincronizza ed esci del tutto',
		page: 'Vedi su GitHub',
		pageTip: 'Apri la pagina di questa versione su GitHub, nel browser',
		close: 'Chiudi',
		closeTip: 'Chiudi (Esc). L’avviso resta nella barra laterale'
	},
	crumb: {
		today: 'Oggi',
		week: 'Settimana',
		inbox: 'Attività',
		projects: 'Projects',
		kanban: 'Kanban',
		github: 'Inbox',
		savedSearches: 'Ricerche salvate',
		settings: 'Impostazioni',
		task: 'Dettaglio'
	},
	sync: {
		running: 'Sincronizzazione…'
	},
	palette: {
		aria: 'Command Palette',
		tabsAria: 'Tipo di risultato',
		tabs: {
			all: 'Tutto',
			tasks: 'Attività',
			actions: 'Azioni',
			nav: 'Vai a'
		},
		tabTip: 'Mostra: {what} (Tab cambia scheda)',
		allResults: 'tutti i risultati',
		commands: {
			goToday: 'Vai a Oggi',
			goWeek: 'Vai a Settimana',
			goInbox: 'Vai ad Attività',
			goKanban: 'Vai a Kanban',
			goGitHub: 'Vai a Inbox di GitHub',
			goEstimate: 'Vai a Da stimare',
			goSettings: 'Vai a Impostazioni',
			lightTheme: 'Passa al tema chiaro',
			darkTheme: 'Passa al tema scuro',
			sync: 'Sincronizza con GitHub',
			resumeTimer: 'Riprendi timer',
			pauseTimer: 'Metti in pausa il timer',
			help: 'Scorciatoie da tastiera',
			create: 'Crea attività «{title}»'
		},
		actions: {
			open: 'Apri nel pannello',
			timer: 'Avvia timer',
			plan: 'Pianifica per oggi',
			move: 'Sposta nella colonna…',
			assign: 'Assegna a…',
			github: 'Apri su GitHub',
			estimate: 'Stima…'
		},
		assignHint: {
			remove: 'rimuovi',
			add: 'assegna'
		},
		estimateNone: 'Da stimare',
		estimateTyped: '{minutes} minuti ({duration})',
		modes: {
			move: 'Sposta nella colonna',
			assign: 'Assegna a',
			estimate: 'Stima'
		},
		sections: {
			openTasks: 'Attività aperte',
			tasks: 'Attività · {count}',
			actionsOn: 'Azioni su «{title}»',
			nav: 'Vai a',
			commands: 'Comandi'
		},
		placeholder: {
			root: 'Cerca attività (#42, repo:acme/api, status:"In Progress") o scrivi un’azione…',
			estimate: 'Minuti, o scegli un’opzione…',
			filter: 'Filtra…'
		},
		searching: 'Ricerca in corso…',
		noResults: 'Nessun risultato per «{query}»',
		empty: 'Nulla da scegliere qui.',
		tips: {
			title: 'Prova con',
			goTo: '«Vai a…» Oggi, Attività, Kanban, Inbox o Impostazioni',
			syntax: '#numero per andare a una issue, repo:owner/nome o status:"In Progress"'
		},
		preview: {
			estimated: 'Stima',
			now: 'Ora',
			tracking: 'timer in funzione'
		},
		footer: {
			navigate: 'naviga',
			open: 'apri',
			apply: 'applica',
			timer: 'avvia timer',
			plan: 'pianifica oggi',
			filter: 'filtra per tipo',
			close: 'chiudi',
			back: 'indietro'
		}
	},
	shortcutsHelp: {
		title: 'Scorciatoie da tastiera',
		closeTip: 'Chiudi la guida (Esc)',
		note: 'I tasti singoli non valgono mentre scrivi in un campo.',
		onlyThisTip: 'Vedi solo le scorciatoie di questa schermata',
		allTip: 'Vedi anche le scorciatoie delle altre schermate',
		hideOthers: 'Nascondi quelle delle altre schermate',
		showOthers: 'Vedi quelle delle altre schermate ({count})'
	},
	shortcuts: {
		global: {
			title: 'In qualsiasi schermata',
			palette: 'Command Palette',
			today: 'Vai a Oggi',
			inbox: 'Vai ad Attività',
			kanban: 'Vai al Kanban',
			github: 'Vai all’Inbox di GitHub',
			estimate: 'Vai a «Da stimare»',
			week: 'Vai a Settimana',
			settings: 'Impostazioni',
			timer: 'Metti in pausa o riprendi il timer',
			sidebar: 'Nascondi o mostra la barra laterale',
			undo: 'Annulla l’ultima azione',
			help: 'Questa guida'
		},
		today: {
			title: 'Oggi',
			next: 'Attività successiva (anche ↓)',
			previous: 'Attività precedente (anche ↑)',
			open: 'Apri il dettaglio',
			timer: 'Avvia il timer di quella selezionata',
			log: 'Registra tempo (1 +15 min · 2 +30 min · 3 +1 h · T altra durata)',
			day: 'Giorno precedente (→ successivo)',
			retry: 'Riprova la sincronizzazione se non è riuscita',
			complete: 'Completa o riapri',
			plan: 'Pianifica o togli dal giorno',
			estimate: 'Stima',
			github: 'Apri la issue su GitHub',
			capacity: 'Modifica la capacità del giorno',
			reorder: 'Sposta su nel piano (Alt+↓ sposta giù)',
			density: 'Alterna densità compatta / comoda'
		},
		week: {
			title: 'Settimana',
			next: 'Scheda successiva (K, precedente)',
			move: 'Sposta la scheda al giorno successivo (←, al precedente)',
			weekday: 'Pianificala per lunedì (2 martedì… 7 domenica)',
			remove: 'Toglila dal suo giorno',
			open: 'Apri il dettaglio',
			timer: 'Avvia o metti in pausa il timer',
			complete: 'Completa o riapri',
			period: 'Periodo successivo (←, precedente)',
			kinds: 'Vedi la settimana (S, lo sprint)',
			today: 'Torna a oggi',
			search: 'Cerca tra le attività da pianificare'
		},
		inbox: {
			title: 'Attività',
			next: 'Successiva (K, precedente)',
			open: 'Apri nel pannello',
			github: 'Apri la issue su GitHub',
			select: 'Seleziona per azioni in blocco',
			search: 'Cerca',
			views: 'Lista (V T tabella, V R roadmap, V K Kanban)',
			density: 'Alterna densità compatta / comoda',
			clearSelection: 'Annulla la selezione'
		},
		github: {
			title: 'Inbox di GitHub',
			next: 'Successivo (K, precedente)',
			open: 'Apri il dettaglio',
			github: 'Apri su GitHub',
			done: 'Segna come fatto (Shift+E, il suo repository; Alt+E, tutto il gruppo)',
			snooze: 'Posticipa (1 pomeriggio · 2 domani · 3 settimana · 4 scegli)',
			mute: 'Silenzia il thread',
			read: 'Segna come letto o da leggere (Shift+U, il suo repository; Alt+U, tutto il gruppo)',
			plan: 'Pianifica oggi (per una PR, la issue che chiude)',
			issue: 'Apri la issue che la PR chiude',
			timer: 'Avvia timer (se è già un’attività)',
			group: 'Filtra per gruppo (2, 3, 4; di nuovo, tutti)',
			layout: 'Raggruppata (V L, lista densa)',
			search: 'Cerca',
			reply: 'Aggiorna l’Inbox (con il dettaglio aperto, rispondi)',
			close: 'Chiudi il dettaglio'
		},
		estimate: {
			title: 'Da stimare',
			next: 'Attività successiva (K, precedente)',
			preset: 'Prima stima con un clic (2, 3… le successive)',
			other: 'Scrivi un altro valore (1h30, 45m)',
			skip: 'Salta l’attività e passa alla successiva',
			open: 'Apri il dettaglio'
		},
		kanban: {
			title: 'Kanban',
			move: 'Sposta la scheda attiva nella colonna precedente (Alt → successiva)',
			open: 'Apri la scheda',
			timer: 'Avvia il timer della scheda',
			plan: 'Pianifica la scheda per oggi',
			columns: 'Colonne successive o espandi quella compressa (Shift ← precedenti)',
			github: 'Apri la issue su GitHub'
		},
		detail: {
			title: 'Dettaglio di un’attività',
			next: 'Attività successiva (K, precedente)',
			scroll: 'Scorri il dettaglio in giù (↑, in su; Pag giù e Pag su, una schermata; Inizio e Fine)',
			timer: 'Avvia o metti in pausa il timer (anche Ctrl+↵)',
			deepWork: 'Deep Work: solo questa attività, con il conto alla rovescia',
			copy: 'Copia la descrizione in markdown',
			plan: 'Aggiungi al piano di oggi',
			log: 'Registra tempo a mano',
			complete: 'Completa o riapri',
			github: 'Apri la issue su GitHub',
			fullScreen: 'Schermo intero',
			close: 'Chiudi (a schermo intero, F o Esc torna al pannello)'
		},
		settings: {
			title: 'Impostazioni',
			sections: 'Aspetto (2 Preferenze, 3 Account, 4 Projects, 5 Inbox, 6 Dati)'
		},
		palette: {
			title: 'Command Palette',
			open: 'Apri l’attività o scegli',
			timer: 'Avvia il timer dell’attività',
			plan: 'Pianificala per oggi',
			create: 'Crea un’attività con il testo scritto',
			filter: 'Filtra per tipo: tutto, attività, azioni o schermate',
			back: 'Torna indietro o chiudi'
		}
	},
	toasts: {
		undo: 'Annulla',
		undoTip: 'Annulla l’azione (Ctrl Z)',
		closeTip: 'Chiudi l’avviso',
		closeAria: 'Chiudi avviso'
	},
	undo: {
		moved: 'Spostata in «{column}»',
		unplanned: 'Tolta dal piano',
		completed: 'Attività completata',
		completedTitle: 'Completata «{title}»',
		blockDeleted: 'Blocco eliminato',
		completedMany: 'Attività completate: {count}'
	},
	timer: {
		openTaskTip: 'Apri l’attività del timer',
		pauseAria: 'Metti in pausa il timer (Ctrl .)',
		pauseTip: 'Pausa: chiude il blocco di tempo in corso (Ctrl .)',
		resumeTip: 'Riprendi: apre un altro blocco sull’ultima attività del timer (Ctrl .)',
		startTip: 'Avvia il timer dell’attività aperta (Ctrl .)',
		resume: 'Riprendi',
		start: 'Avvia questa'
	},
	idle: {
		/** Split around the minutes: «Per <minutes> non hai usato il computer». */
		titleBefore: 'Per',
		titleAfter: 'non hai usato il computer',
		/** Split around the times: «Dalle <from> alle <to>. Cosa stavi facendo?». */
		from: 'Dalle',
		to: 'alle',
		question: '. Cosa stavi facendo?',
		keepTip: 'Questo tempo conta per l’attività del timer (Esc)',
		keep: 'Continuavo con «{title}»',
		keepHint: 'Questo tempo conta nel timer',
		breakTip: 'Questo tempo non conta: viene sottratto dal timer',
		break: 'Era una pausa',
		breakHintRunning: 'Viene sottratto dal timer',
		breakHintStopped: 'Non viene registrato',
		assignTitle: 'Registralo su un’attività',
		searchPlaceholder: 'Cerca: #numero o titolo',
		searchAria: 'Cerca attività',
		taskTip: 'Registra questo tempo sull’attività come blocco manuale',
		emptyPlan: 'Non ci sono attività nel piano di oggi: cercane una.',
		noMatch: 'Nessuna attività aperta corrisponde.'
	},
	tray: {
		pause: 'Pausa',
		/** Rust replaces `{title}` with the running task's title, shortened. */
		complete: 'Completa «{title}»',
		stopped: 'Nessun timer in funzione',
		resume: 'Riprendi l’ultima attività',
		plan: 'Piano di oggi',
		open: 'Apri Nexus',
		quit: 'Esci',
		inbox: (n) => `Inbox: ${n} ${n === 1 ? 'urgente' : 'urgenti'}`
	},
	age: {
		/** Also read inside «{age} fa», so it cannot be «ora». */
		now: '< 1 min',
		minutes: '{count} min',
		hours: '{count} h',
		days: '{count} g'
	},
	errors: {
		validation: 'Dato non valido: {detail}',
		githubAuth: 'GitHub ha rifiutato il token. Controlla che non sia scaduto e che abbia i permessi read:project e repo.',
		githubNotConnected: 'Collega il tuo account GitHub in Impostazioni.',
		githubRateLimit: 'GitHub ha limitato le richieste. Riprova dopo le {time}.',
		network: 'Impossibile connettersi a GitHub. Controlla la connessione a internet.',
		githubForbidden:
			'Il token non ha il permesso di leggere questi dati su GitHub. A un token classico servono read:project e repo; a uno fine-grained, l’accesso all’organizzazione e il suo permesso «Projects».',
		githubUnavailable: 'GitHub non ha risposto in tempo, nemmeno dopo vari tentativi. Sincronizza di nuovo tra un po’.',
		githubUnexpected: 'GitHub ha dato una risposta inattesa: {detail}',
		projectAlreadyConfigured: 'Questo Project è già configurato. Rimuovilo prima se vuoi cambiarne la mappatura.',
		notFound: 'Elemento non trovato: potrebbe essere stato eliminato o il token potrebbe non avere più accesso.',
		taskNotLinked: 'È un’attività locale: non ha una issue su GitHub.',
		browserOpen: 'Impossibile aprire il browser: {detail}',
		storage: 'Impossibile salvare su questo computer: {detail}',
		updateRejected: 'Il file scaricato non corrisponde a quello pubblicato da GitHub, quindi non è stato installato. Riprova o scaricalo dalla pagina della versione.',
		updateFailed: 'Installazione non riuscita: {detail}'
	}
};
