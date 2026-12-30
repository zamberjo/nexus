import type { Translation } from '../catalog';
import type { estimate as es } from '../es/estimate';

export const estimate: Translation<typeof es> = {
	title: 'Da stimare',
	intro: 'Senza stima non contano nella capacità del giorno. Scegli con un clic o con i tasti',
	introAnd: 'e',
	progress: 'Stimate {done} di {total}',
	sync: {
		savedCopy: 'Ultima sincronizzazione alle {time}',
		onReconnect: 'Le stime restano salvate qui e vengono inviate al campo del Project al ritorno della connessione.'
	},
	empty: {
		title: 'Tutto è stimato',
		body: 'Le tue attività aperte contano già nella capacità del giorno. Quelle nuove compariranno qui.',
		goToday: 'Vai a Oggi',
		goTodayTip: 'Vai alla schermata Oggi (Alt 1)'
	},
	row: {
		estimated: 'Stimata',
		openTip: '{title} · apri il dettaglio',
		local: 'locale',
		presetTip: 'Imposta la stima a {duration}',
		presetTipWithKey: 'Imposta la stima a {duration} ({key})',
		customPlaceholder: 'altra…',
		customLabel: 'Altra stima (1h30, 45m)',
		skip: 'Salta',
		skipped: 'Saltata',
		skipTip: 'Lasciala per dopo e passa alla successiva (S)',
		unskipTip: 'Riproponila (S)'
	},
	done: 'Tutto stimato: ora contano nella capacità del giorno.',
	footer: {
		move: 'naviga',
		estimate: 'stima',
		custom: 'altro valore',
		skip: 'salta',
		goToday: 'vai a Oggi'
	}
};
