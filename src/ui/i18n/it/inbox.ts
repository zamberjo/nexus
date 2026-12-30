import type { Translation } from '../catalog';
import type { inbox as es } from '../es/inbox';

/** The «Attività» screen (/inbox): list, table, roadmap, filters and saved views. */
export const inbox: Translation<typeof es> = {
	title: 'Attività',
	local: 'locale',
	openDetailTip: '{title} · apri il dettaglio',
	plannedToday: 'Pianificata per oggi',
	layout: {
		group: 'Vista',
		tableOrRoadmap: 'Tabella o roadmap',
		kanban: 'Kanban',
		kanbanTip: 'Vedi il Kanban (V K)',
		list: 'Lista',
		listTip: 'Vedi Attività come lista (V L)',
		table: 'Tabella',
		tableTip: 'Vedi Attività come tabella (V T)',
		roadmap: 'Roadmap',
		roadmapTip: 'Vedi sul calendario le attività con scadenza (V R)'
	},
	savedViews: {
		save: 'Salva vista',
		saveTip: 'Salva la ricerca, i filtri e la vista con un nome; compare nella barra laterale',
		namePlaceholder: 'Nome della vista…',
		name: 'Nome della vista',
		confirm: 'Salva',
		confirmTip: 'Salva la vista con questo nome',
		saved: 'Vista «{name}» salvata'
	},
	filters: {
		add: 'Filtro',
		addTip: 'Aggiungi un filtro: repository, etichetta, persona, colonna, stato della PR…',
		filterBy: 'Filtra per {kind}',
		toggleOther: 'Attiva o rimuovi il filtro «{name}»',
		back: 'Torna ai tipi di filtro',
		remove: 'Rimuovi filtro {name}',
		removeTip: 'Rimuovi questo filtro',
		search: 'Cerca nella vista',
		searchPlaceholder: 'Cerca nella vista…',
		plannedToday: 'Pianificate per oggi',
		unestimated: 'Da stimare',
		includeCompleted: 'Includi completate',
		kind: {
			repo: 'repo',
			label: 'etichetta',
			assignee: 'assegnatario',
			column: 'colonna',
			pr: 'PR'
		},
		chip: {
			today: 'oggi',
			planned: 'pianificate',
			notPlanned: 'non pianificate',
			estimate: 'stima',
			unestimated: 'da stimare',
			completed: 'completate',
			included: 'incluse'
		}
	},
	count: {
		tasks: '{count} attività',
		dated: '{count} con scadenza',
		estimated: 'di stima'
	},
	group: {
		tip: 'Raggruppa la lista per colonna, repository, priorità o persona',
		label: 'Raggruppa',
		by: 'Raggruppa per',
		option: 'Gruppi: {name}',
		none: 'Nessuno',
		column: 'Colonna',
		repo: 'Repository',
		priority: 'Priorità',
		assignee: 'Assegnatario',
		all: 'Tutte',
		localTasks: 'Attività locali',
		noColumn: 'Senza colonna',
		unassigned: 'Non assegnate',
		expand: 'Espandi',
		fold: 'Comprimi',
		toggle: '{action} {name}',
		toggleTip: '{action} il gruppo',
		estimated: 'stima'
	},
	syncBanner: {
		savedCopy: 'Questa è la copia delle {time}',
		onReconnect: 'Le modifiche a colonna e priorità vengono inviate al ritorno della connessione.'
	},
	empty: {
		filteredTitle: 'Nessuna attività corrisponde ai filtri',
		filteredBody: 'I filtri si combinano: devono essere soddisfatti tutti. Rimuovine uno per ampliare la ricerca.',
		title: 'Non ci sono attività aperte',
		body: 'Collega un Project in Impostazioni o crea un’attività locale in Oggi.',
		clear: 'Rimuovi filtri',
		clearTip: 'Rimuovi tutti i filtri e la ricerca',
		create: 'Crea un’attività in Oggi',
		createTip: 'Vai a Oggi (Alt 1)'
	},
	row: {
		select: 'Seleziona {title}',
		planDay: '+ giorno',
		planDayTip: 'Pianifica per oggi (P)',
		unestimated: 'da stimare',
		estimated: 'stima',
		untracked: 'non registrato',
		tracked: 'registrato',
		pauseTip: 'Metti in pausa il timer di questa attività (Ctrl .)',
		startTip: 'Avvia il timer di questa attività (Ctrl ↵)',
		pause: 'Metti in pausa il timer',
		start: 'Avvia timer'
	},
	table: {
		title: 'Titolo',
		issue: 'Repo · n.',
		column: 'Colonna',
		priority: 'Priorità',
		estimate: 'Stima',
		tracked: 'Registrato',
		pr: 'PR',
		due: 'Scadenza',
		sortTip: 'Ordina per {name}; un altro clic inverte l’ordine'
	},
	roadmap: {
		task: 'Attività',
		week: 'sett. {date}',
		emptyTitle: 'Nessuna attività ha una scadenza',
		emptyBody: 'La roadmap mostra le attività con scadenza, settimana per settimana. Trascinane una da «Senza scadenza» alla sua settimana o imposta la data nel dettaglio.',
		dueTip: '{title} · scadenza: {date}',
		undated: 'Senza scadenza',
		undatedToggle: 'Espandi o comprimi «Senza scadenza»',
		undatedToggleTip: 'Espandi o comprimi',
		undatedHint: 'Trascinale su una settimana per dare loro una data',
		dragTip: 'Trascina «{title}» su una settimana per darle una scadenza'
	},
	shortcuts: {
		move: 'naviga',
		detail: 'dettaglio',
		select: 'seleziona',
		planToday: 'pianifica oggi',
		timer: 'timer',
		density: 'densità',
		search: 'cerca'
	},
	selection: {
		count: 'Selezionate: {count}',
		moveTo: 'Sposta nella colonna',
		movePlaceholder: 'Sposta in…',
		moved: 'Attività spostate: {count}',
		plan: 'Pianifica oggi',
		planTip: 'Pianifica per oggi le attività selezionate',
		planned: 'Attività pianificate per oggi: {count}',
		complete: 'Completa',
		completeTip: 'Segna come fatte le attività selezionate (puoi annullare)',
		clear: 'Annulla selezione (Esc)',
		clearTip: 'Annulla la selezione (Esc)'
	}
};
