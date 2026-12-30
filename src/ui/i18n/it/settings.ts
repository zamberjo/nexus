import type { Translation } from '../catalog';
import type { settings as es } from '../es/settings';

/** Settings screens: the six subpages under /settings/<section>. */
export const settings: Translation<typeof es> = {
	title: 'Impostazioni',
	saved: 'Salvato',
	sections: {
		appearance: { title: 'Aspetto', subtitle: 'Lingua, tema e densità delle liste.' },
		preferences: { title: 'Preferenze', subtitle: 'Stima, timer e inattività.' },
		account: { title: 'Account GitHub', subtitle: 'L’account con cui Nexus legge i tuoi Projects.' },
		projects: { title: 'Projects', subtitle: 'I Projects di GitHub seguiti da Nexus.' },
		inbox: { title: 'Inbox di GitHub', subtitle: 'I repo che segui e le tue ricerche salvate.' },
		data: { title: 'Dati', subtitle: 'Tutto resta sul tuo computer (local-first).' }
	},
	nav: {
		label: 'Sezioni di Impostazioni',
		sectionTip: '{title}: {subtitle} ({key})',
		shortcuts: 'Scorciatoie da tastiera',
		shortcutsTip: 'Vedi tutte le scorciatoie da tastiera (?)'
	},
	unknownSection: 'Questa sezione di Impostazioni non esiste.',
	needsAccount: {
		title: 'Nessun account GitHub',
		text: 'Collega il tuo account GitHub per {what}. Nel frattempo puoi usare le attività locali.',
		connect: 'Collega GitHub',
		connectTip: 'Vai a «Account GitHub» per incollare un token (3)',
		forProjects: 'scegliere i Projects di cui vuoi vedere le attività in Nexus',
		forInbox: 'vedere la tua Inbox, seguire repo e salvare ricerche'
	},
	language: {
		title: 'Lingua',
		help: 'Quando la cambi, la finestra si ricarica. Il timer non si ferma.',
		system: 'Quella del sistema ({language})'
	},
	theme: {
		title: 'Tema',
		help: '«Sistema» segue il tema chiaro o scuro del sistema operativo.',
		system: { label: 'Sistema', hint: 'Cambia con il desktop', tip: 'Segui il tema chiaro o scuro del sistema' },
		light: { label: 'Chiaro', hint: 'Sfondo caldo, testo scuro', tip: 'Usa sempre il tema chiaro' },
		dark: { label: 'Scuro', hint: 'Meno luminosità di notte', tip: 'Usa sempre il tema scuro' }
	},
	density: {
		title: 'Densità delle liste',
		help: 'Vale per Oggi, Attività e Inbox. Puoi cambiarla anche dalla vista stessa.',
		compact: {
			name: 'Compatta',
			text: 'Una riga per attività. Ne entrano di più sullo schermo: ideale per rivedere e riordinare.',
			data: 'riga 44 px · ~17 attività visibili'
		},
		comfortable: {
			name: 'Comoda',
			text: 'Due righe con repo, etichette, PR e check. Stima e tempo più in evidenza.',
			data: 'riga 64 px · ~12 attività visibili'
		},
		cardTip: 'Usa la densità {density} in tutte le liste',
		perView: 'Ricorda la densità per vista',
		perViewHelp: 'Oggi, Attività e Inbox possono avere ciascuna la propria.',
		perViewOffTip: 'Non ricordare più la densità di ogni lista: tutte useranno quella scelta sopra',
		perViewOnTip: 'Ogni lista ricorda la propria densità quando la cambi da lì',
		reset: 'Ripristina',
		resetTip: 'Dimentica la densità di ogni lista e usa ovunque quella scelta sopra',
		shortcut: 'Scorciatoia per cambiarla in qualsiasi lista'
	},
	preferences: {
		estimate: {
			title: 'Stima',
			helpBefore: 'Le stime che scegli con un clic nelle attività e nella Command Palette. Separale con virgole: ',
			helpExample: '1h, 2h, 4h',
			helpOr: ' o ',
			helpExample2: '90m',
			helpAfter: '.',
			presetsLabel: 'Stime con un clic',
			invalid: (wrong) => `Valore non riconosciuto: «${wrong.join('», «')}». Usa ore o minuti: 1h, 90m, 1h30.`
		},
		timer: {
			title: 'Timer',
			stopOnClose: 'Ferma il timer quando esci da Nexus',
			stopOnCloseHelp:
				'Con l’icona nell’area di notifica, chiudere la finestra la nasconde soltanto: per uscire usa «Esci» nel suo menu. Se disattivi l’opzione, il tempo continua a scorrere ad app chiusa finché non fermi il timer.',
			idle: 'Al ritorno dopo un periodo senza mouse né tastiera, chiedi cosa stavo facendo',
			idleFrom: 'a partire da',
			idleMinutes: 'minuti',
			idleMinutesLabel: 'Minuti di inattività',
			idleHelp: 'Puoi lasciare quel tempo nel timer, sottrarlo come pausa o registrarlo su un’altra attività.',
			idleUnavailable:
				'Questo desktop non comunica l’inattività (Nexus la legge da GNOME o dallo ScreenSaver di freedesktop): non ti verrà chiesto nulla.'
		}
	},
	scope: {
		title: 'Cosa portare da GitHub',
		help: 'Le issue, le PR e le notifiche di queste organizzazioni, persone o repository, e nient’altro. Vale solo su questo computer: su un altro puoi scegliere diversamente.',
		everything: 'Tutto ciò che vede il tuo token.',
		placeholder: 'organizzazione o owner/repo',
		label: 'Organizzazione, persona o repository',
		add: 'Aggiungi',
		addTip: 'Aggiungi alla lista; non cambia nulla finché non salvi',
		suggestionTip: 'Aggiungi {owner} alla lista',
		remove: 'Togli {entry}',
		invalid: '«{entry}» non sembra un’organizzazione, una persona o un repository (owner/repo).',
		consequence: 'Le attività escluse spariscono da Nexus ma il loro tempo resta salvato, e tornano se le includi di nuovo. Le tue ricerche salvate non hanno limiti.',
		save: 'Salva',
		saveTip: 'Applica e sincronizza di nuovo',
		outside: 'fuori da ciò che porti',
		outsideTip: 'Da questo repo non arriva nulla: non è in «Cosa portare da GitHub» (Account GitHub)'
	},
	account: {
		connection: 'Connessione',
		connectedAs: 'Account collegato: ',
		tokenStored: 'Con un token personale salvato nel portachiavi del sistema.',
		disconnect: 'Scollega',
		disconnectTip: 'Scollega l’account: elimina il token dal portachiavi. Le attività importate restano',
		manageProjects: 'Gestisci i Projects',
		manageProjectsTip: 'Scegli i Projects di GitHub seguiti da Nexus (4)',
		pasteToken: 'Incolla un token personale di GitHub. Viene salvato nel portachiavi del sistema, mai nel database di Nexus.',
		tokenPlaceholder: 'ghp_…',
		connect: 'Collega',
		connecting: 'Collegamento…',
		connectTip: 'Verifica il token con GitHub e salvalo nel portachiavi del sistema'
	},
	projects: {
		title: 'Projects seguiti',
		help: 'Nexus sincronizza le loro issue e invia il tempo registrato al campo che scegli.',
		add: 'Aggiungi Project',
		addTip: 'Scegli un Project di GitHub per importarne le issue come attività: scegli, mappa i campi e filtra',
		emptyTitle: 'Nessun Project',
		emptyText:
			'Non segui ancora nessun Project v2. Aggiungine uno e le sue issue arriveranno come attività; nel frattempo puoi usare le attività locali.',
		meta: 'Projects v2 · colonne: {count}',
		sync: 'Sincronizza',
		syncTip: 'Scarica ora le issue del Project e invia colonna, stima e tempo modificati in Nexus',
		remove: 'Rimuovi',
		removeTip: 'Smetti di seguire questo Project in Nexus; su GitHub non cambia nulla',
		columns: 'Colonne: ',
		timeField: 'Tempo registrato: {value}',
		timeNotSynced: 'non sincronizzato',
		timeSyncedIn: 'sincronizzato in {unit}',
		hours: 'ore',
		minutes: 'minuti',
		neverSynced: 'Mai sincronizzato',
		lastSynced: 'Ultima sincronizzazione: {when}',
		syncResult: (r) =>
			`nuove: ${r.created} · aggiornate: ${r.updated} · rimosse: ${r.removed} · fuori dal filtro: ${r.skipped}${r.pushed === 0 ? '' : ` · tempo inviato: ${r.pushed}`}`,
		filterAssignedToMe: 'assegnate a me',
		filterAnyone: 'di chiunque',
		filterSummary: 'Importa le issue {who}',
		filterSummaryExcept: 'Importa le issue {who}, tranne quelle in {columns}',
		saveFilter: 'Salva filtro',
		saveFilterTip: 'Salva quali issue vengono importate da questo Project',
		cancelFilterTip: 'Scarta le modifiche al filtro',
		editFilter: 'cambia',
		editFilterTip: 'Cambia quali issue vengono importate: solo quelle assegnate a te e quali colonne escludere',
		form: {
			threeSteps: 'Tre passaggi: scegli, mappa i campi e filtra.',
			stepsLabel: 'Passaggi',
			steps: { choose: 'Scegli Project', map: 'Mappa campi', filter: 'Filtro' },
			chooseLegend: '1 · Scegli un Project',
			project: 'Project',
			choosePlaceholder: 'Scegli un Project…',
			byUrl: 'Non è nella lista? Incolla il suo URL',
			urlPlaceholder: 'https://github.com/orgs/…/projects/14',
			find: 'Cerca',
			findTip: 'Cerca il Project tramite il suo URL di GitHub',
			inaccessibleBefore: 'Il token non può leggere i Projects di {owners}. Con un token classico serve il permesso ',
			inaccessibleMiddle: ' (e ',
			inaccessibleAfter: ' per scrivere); con uno fine-grained, il permesso «Projects» in ogni organizzazione.',
			mapLegend: '2 · Mappa i campi',
			statusField: 'Colonne del Kanban (campo single-select)',
			fieldWithOptions: '{name} (opzioni: {count})',
			estimateField: 'Stima (campo numerico)',
			timeSpentField: 'Tempo registrato (campo numerico)',
			doNotSync: 'Non sincronizzare',
			unit: 'Unità (stima e tempo)',
			filterLegend: '3 · Quali attività importare',
			cancelTip: 'Non aggiungere il Project (Esc)',
			saveTip: 'Inizia a seguire il Project con questa mappatura dei campi e questo filtro'
		}
	},
	importFilter: {
		legend: 'Quali issue importare come attività',
		onlyMine: 'Solo quelle assegnate a me',
		exclude: 'Non importare quelle in:'
	},
	workflow: {
		title: 'Flusso di lavoro',
		onStart: 'All’avvio del timer, sposta in',
		onComplete: 'Al completamento, sposta in',
		onReopen: 'Alla riapertura, riporta in',
		doNotMove: 'Non spostare',
		priorityFrom: 'Priorità delle issue dal campo',
		noPriorityField: 'Nessuno (priorità solo in Nexus)',
		currentField: 'campo attuale',
		priorityOptionTip: '{name}: {level} (in base all’ordine su GitHub)',
		levels: { urgent: 'priorità massima', high: 'alta', medium: 'media', low: 'bassa' },
		rounding: 'Tempo su GitHub: arrotonda a',
		minDelta: 'e non inviare variazioni inferiori a',
		minutes: '{count} min',
		alwaysPush: 'zero (invia sempre)',
		help: 'Pianificare un’attività non la sposta. I cambi di colonna e il tempo vengono inviati quando metti in pausa, completi o chiudi l’app (mai con il timer in funzione), e a ogni sincronizzazione se è rimasto qualcosa in sospeso.'
	},
	rules: {
		title: 'Regole per proporre il piano',
		help: 'Quali attività entrano quando premi «Proponi piano» e in che ordine. Quelle scadute o rimaste da un altro giorno vengono sempre prima; all’interno di una colonna conta la priorità.',
		noColumns: 'Aggiungi un Project per ordinarne le colonne.',
		first: 'Per prime',
		firstTip: 'Proponi queste prima delle altre, nell’ordine della lista',
		normal: 'Normale',
		normalTip: 'Proponile dopo le prime',
		never: 'Mai',
		neverTip: 'Non proporre attività di questa colonna',
		up: 'Sposta su «{column}»',
		ruleOf: 'Regola della colonna {column}',
		unestimated: 'Proponi anche le attività da stimare',
		fallback: 'contandole come',
		fallbackLabel: 'Durata attribuita a un’attività da stimare',
		fallbackInvalid: 'Scrivi una durata, come 30m, 1h o 1h30.'
	},
	blocks: {
		title: 'Blocchi fissi',
		help: 'Tempo già occupato ogni settimana (il daily, il pranzo). Viene sottratto dalla capacità del giorno e le proposte di piano ne tengono conto.',
		titlePlaceholder: 'Daily, pranzo…',
		titleLabel: 'Nome del blocco',
		days: 'Giorni della settimana',
		from: 'Dalle',
		to: 'Alle',
		add: 'Aggiungi',
		addTip: 'Riserva questo tempo ogni settimana',
		remove: 'Rimuovi «{title}»',
		timeInvalid: 'Scrivi l’ora di inizio e quella di fine (9:30, 1330). La fine deve essere successiva all’inizio.',
		daysMissing: 'Scegli almeno un giorno della settimana.',
		everyDay: 'tutti i giorni',
		workingDays: 'dal lunedì al venerdì'
	},
	inbox: {
		show: {
			title: 'Cosa mostrare',
			hideOthersDrafts: 'Nascondi le bozze degli altri',
			hideOthersDraftsHelp: 'Le PR in bozza che non sono tue non compaiono né contano nell’Inbox, e si vedono quando vengono segnate come pronte per la review. Le tue si vedono sempre.',
			notifyUrgent: 'Notifica sul desktop ciò che è urgente',
			notifyUrgentHelp: 'Quando qualcuno ti menziona o ti chiede una review. Avvisa solo delle novità, e non mentre guardi l’Inbox.',
			notifyDescriptions: 'Notifica sul desktop quando cambia la descrizione di un’attività',
			notifyDescriptionsHelp: 'Quando un’altra persona modifica la issue. L’attività resta segnalata nelle liste finché non la apri.'
		},
		levels: {
			silent: { label: 'Silenzio', tip: 'Solo se ti menzionano o ti chiedono una review' },
			releases: { label: 'Release', tip: 'In più, le release pubblicate' },
			prs: { label: 'PR e release', tip: 'In più, le PR nuove e unite' },
			all: { label: 'Tutto', tip: 'In più, le nuove issue' }
		},
		follows: {
			title: 'Repository che segui',
			help: 'Scegli i repo e quanto rumore vuoi da ciascuno nell’Inbox di GitHub.',
			levelLabel: 'Rumore di {repo}',
			levelTip: '{label}: {tip}',
			unfollow: 'Smetti di seguire {repo}',
			empty: 'Non segui nessun repo. Ciò che ti riguarda (menzioni, review, le tue PR) arriva comunque.',
			repoPlaceholder: 'owner/repo',
			repoLabel: 'Repo da seguire',
			follow: 'Segui',
			followTip: 'Segui il repo con «PR e release»',
			alwaysArrive: 'Le menzioni e le review che ti riguardano arrivano sempre, qualunque sia il livello.'
		},
		searches: {
			title: 'Ricerche salvate',
			help: 'Incolla un filtro di GitHub e salvalo come vista con un nome; compare nella barra laterale.',
			edit: 'Modifica ricerca {name}',
			remove: 'Rimuovi ricerca {name}',
			new: 'Nuova ricerca',
			editing: 'Modifica ricerca',
			queryPlaceholder: 'is:pr is:open review-requested:@me org:acme',
			queryLabel: 'Query di GitHub',
			namePlaceholder: 'Nome',
			nameLabel: 'Nome della ricerca',
			checking: 'Verifica su GitHub…',
			validBefore: 'Filtro valido · ',
			validAfter: ' {count|risultato|risultati} ora',
			cancelTip: 'Interrompi la modifica',
			save: 'Salva ricerca',
			saveTip: 'Salva la ricerca con questo nome'
		}
	},
	reset: {
		title: 'Elimina tutti i dati',
		text: 'Elimina da questo computer le attività, il tempo registrato, i piani, i Projects configurati, le viste salvate e le preferenze, e rimuove il token di GitHub dal portachiavi. Ciò che è già su GitHub non viene toccato. L’operazione è irreversibile.',
		open: 'Elimina tutti i dati…',
		openTip: 'Chiede conferma prima di eliminare tutti i dati da questo computer',
		word: 'ELIMINA',
		confirmBefore: 'Scrivi ',
		confirmAfter: ' per confermare:',
		confirm: 'Elimina tutto',
		confirming: 'Eliminazione…',
		confirmTip: 'Elimina tutto e riavvia l’app; l’operazione è irreversibile',
		cancelTip: 'Non eliminare nulla'
	}
};
