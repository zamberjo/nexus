import type { Translation } from '../catalog';
import type { kanban as es } from '../es/kanban';

export const kanban: Translation<typeof es> = {
	title: 'Kanban',
	views: {
		label: 'Vista',
		kanban: 'Kanban',
		list: 'Lista',
		listTip: 'Attività come lista (V L)',
		table: 'Tabella',
		tableTip: 'Attività come tabella (V T)'
	},
	projectLabel: 'Project',
	legend: {
		label: 'Colonne',
		title: 'Colonne',
		expandTip: 'Espandi la colonna {name}',
		foldTip: 'Comprimi la colonna {name} in una linguetta'
	},
	excluded: {
		showTip: 'Mostra le colonne escluse dal filtro di importazione: le loro attività non vengono sincronizzate',
		hideTip: 'Nascondi le colonne non sincronizzate (si cambiano in Impostazioni, nel filtro del Project)',
		show: (n) => `Mostra ${n} ${n === 1 ? 'colonna non sincronizzata' : 'colonne non sincronizzate'}`,
		hide: 'Nascondi le colonne non sincronizzate',
		notice: 'Colonna esclusa dal filtro: l’attività uscirà da Nexus alla prossima sincronizzazione.'
	},
	sync: {
		savedCopy: 'Questa è la bacheca delle {time}',
		onReconnect: 'Ciò che sposti viene salvato e inviato al ritorno della connessione.'
	},
	empty: {
		title: 'Non segui ancora nessun Project di GitHub',
		body: 'Aggiungine uno in Impostazioni e le sue colonne compariranno qui.',
		action: 'Aggiungi Project in Impostazioni',
		actionTip: 'Vai a Impostazioni › Projects'
	},
	column: {
		showLabel: 'Mostra la colonna {name} ({count})',
		showTip: 'Mostra la colonna {name} ({count}) (Shift →)',
		label: 'Colonna {name}',
		estimateTip: 'Somma delle stime della colonna',
		tasksLabel: 'attività nella colonna {name}',
		empty: 'Nessuna attività',
		without: 'Senza colonna',
		withoutTasksLabel: 'attività senza colonna'
	},
	card: {
		local: 'locale',
		running: 'Timer in funzione',
		openTip: '{title} · apri il dettaglio',
		sprint: 'Sprint',
		domain: 'Domain',
		comments: 'Commenti: {count}',
		moveLeftTip: 'Sposta nella colonna precedente; GitHub si aggiorna alla sincronizzazione (Alt ←)',
		moveLeft: 'Sposta nella colonna precedente',
		moveRightTip: 'Sposta nella colonna successiva; GitHub si aggiorna alla sincronizzazione (Alt →)',
		moveRight: 'Sposta nella colonna successiva',
		timerTip: 'Avvia il timer di questa attività (Ctrl ↵)',
		timer: 'Avvia timer'
	},
	scroll: {
		position: '{shown} di {total} colonne',
		previous: 'Colonne precedenti (Shift ←)',
		next: 'Colonne successive (Shift →)'
	},
	footer: {
		pick: 'scegli scheda',
		move: 'cambia colonna',
		detail: 'dettaglio',
		plan: 'pianifica oggi',
		timer: 'timer',
		columns: 'colonne'
	},
	toast: {
		planned: '«{title}» nel piano di oggi',
		moveFailed: 'Impossibile spostare «{title}» in «{column}»: {error}'
	},
	/** Small chips shared by the board and other screens. */
	chips: {
		priorityTip: 'Priorità {name}',
		prTip: 'PR #{number} · {state} · {title}',
		moveToColumn: 'Sposta nella colonna',
		noColumn: 'senza colonna',
		sprintShort: 'S{number}'
	}
};
