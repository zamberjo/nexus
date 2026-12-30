import type { Translation } from '../catalog';
import type { estimate as es } from '../es/estimate';

export const estimate: Translation<typeof es> = {
	title: 'Por estimar',
	intro: 'Sem estimativa não contam para a capacidade do dia. Escolha com um clique ou com as teclas',
	introAnd: 'e',
	progress: '{done} de {total} estimadas',
	sync: {
		savedCopy: 'Última sincronização às {time}',
		onReconnect: 'As estimativas ficam guardadas aqui e são enviadas para o campo do Project quando a ligação voltar.'
	},
	empty: {
		title: 'Está tudo estimado',
		body: 'As suas tarefas abertas já contam para a capacidade do dia. As novas aparecerão aqui.',
		goToday: 'Ir para Hoje',
		goTodayTip: 'Ir para a vista Hoje (Alt 1)'
	},
	row: {
		estimated: 'Estimada',
		openTip: '{title} · abrir os detalhes',
		local: 'local',
		presetTip: 'Estimar em {duration}',
		presetTipWithKey: 'Estimar em {duration} ({key})',
		customPlaceholder: 'outra…',
		customLabel: 'Outra estimativa (1h30, 45m)',
		skip: 'Saltar',
		skipped: 'Saltada',
		skipTip: 'Deixá-la para depois e passar à seguinte (S)',
		unskipTip: 'Voltar a propô-la (S)'
	},
	done: 'Tudo estimado: já contam para a capacidade do dia.',
	footer: {
		move: 'navegar',
		estimate: 'estimar',
		custom: 'outra duração',
		skip: 'saltar',
		goToday: 'ir para Hoje'
	}
};
