import type { Translation } from '../catalog';
import type { today as es } from '../es/today';

/** The «Hoje» screen: day plan, capacity, proposal, pending tasks and their rows. */
export const today: Translation<typeof es> = {
	status: {
		opening: 'a abrir a base de dados…',
		noDatabase: 'sem base de dados: {message}',
		loaded: (isToday: boolean, date: string, count: number, capacity: string) =>
			`${isToday ? 'hoje ' : ''}${date} · ${count} ${count === 1 ? 'tarefa' : 'tarefas'} · ${capacity} de capacidade`
	},
	dayLabel: {
		today: 'hoje',
		other: 'nesse dia'
	},
	header: {
		today: 'Hoje',
		day: 'Dia',
		prevTip: 'Ver o plano do dia anterior (←)',
		prev: 'Dia anterior',
		todayTip: 'Voltar ao plano de hoje',
		todayButton: 'hoje',
		nextTip: 'Ver o plano do dia seguinte (→)',
		next: 'Dia seguinte'
	},
	propose: {
		button: 'Propor plano',
		tip: 'Propõe as tarefas que cabem na capacidade do dia, segundo a coluna e a estimativa; depois pode aceitar ou descartar a proposta'
	},
	sync: {
		savedCopy: 'A mostrar o que foi guardado às {time}',
		onReconnect: 'O tempo registado é enviado quando a ligação voltar; o resto funciona sem rede.'
	},
	capacity: {
		planned: 'Planeado',
		capacity: 'Capacidade',
		input: 'Capacidade do dia em horas (c)',
		hoursUnit: 'h',
		reserved: 'Reservado',
		reservedTip: 'Blocos fixos deste dia: {blocks}. São descontados da capacidade e alteram-se em Definições › Preferências',
		tracked: 'Registado {day}',
		overload: '{amount} a mais',
		remaining: 'Ainda cabem {amount}'
	},
	proposal: {
		title: 'Proposta de plano',
		nothingFits: 'Não há tarefas estimadas que caibam no que resta do dia.',
		summary: '{count|Cabe|Cabem} {count} {count|tarefa|tarefas}; ficariam {remaining} livres.',
		doesNotFit: 'não cabe',
		accept: 'Aceitar',
		acceptTip: 'Adicionar as tarefas propostas ao plano do dia',
		discard: 'Descartar',
		discardTip: 'Descartar a proposta sem alterar o plano'
	},
	plan: {
		title: 'Plano do dia',
		count: (n: number) => (n === 1 ? '1 tarefa' : `${n} tarefas`),
		reorder: 'Reordenar',
		emptyTitle: 'O seu dia ainda não tem plano',
		emptyHint: 'Prima P sobre uma tarefa de Pendentes ou deixe o Nexus propor um plano que caiba nas suas {capacity}.',
		addTask: 'Adicionar tarefa',
		addTaskTip: 'Escrever o número de uma issue ou o título de uma tarefa para a adicionar ao plano',
		remove: 'Remover do plano (P)',
		removeTip: 'Remover do plano deste dia; a tarefa continua em Pendentes (P)'
	},
	columns: {
		task: 'Tarefa',
		id: 'ID',
		column: 'Coluna',
		pr: 'PR',
		estimated: 'Estimado',
		tracked: 'Registado'
	},
	pending: {
		title: 'Pendentes',
		count: '{count} {count|aberta|abertas} por planear',
		newPlaceholder: 'Nova tarefa pendente… escreva o título e prima Enter',
		newLabel: 'Nova tarefa pendente',
		plan: '+ dia',
		planTip: 'Planear para este dia (P)',
		empty: 'Não há tarefas pendentes fora do plano. Escreva em cima para adicionar uma.'
	},
	shortcuts: {
		move: 'navegar',
		detail: 'detalhes',
		timer: 'cronómetro',
		complete: 'concluir',
		plan: 'planear / remover',
		estimate: 'estimar',
		log: 'registar'
	},
	completed: 'Concluída (x)',
	row: {
		local: 'local',
		openDetail: '{title} · abrir os detalhes',
		comments: '{count} {count|comentário|comentários} no GitHub',
		estimated: 'estimado',
		untracked: 'sem registo',
		tracked: 'registado',
		trackedTip: (day: string, total: string | null) => `Registado ${day}${total === null ? '' : ` · ${total} no total`}`,
		timerPauseTip: 'Pausar o cronómetro desta tarefa (Ctrl .)',
		timerStartTip: 'Cronometrar esta tarefa; para o cronómetro que estiver a contar (Ctrl ↵)',
		timerPause: 'Pausar cronómetro',
		timerStart: 'Iniciar cronómetro',
		logMenu: {
			button: 'Registar tempo (I)',
			buttonTip: 'Registar tempo: +15 min, +30 min, +1 h ou outra duração (I)',
			label: 'Registar tempo',
			presetTip: 'Registar {amount} que terminam agora',
			preset: (minutes: number) => (minutes === 60 ? '+1 h' : `+${minutes} min`),
			other: 'Outra duração…',
			otherTip: 'Escrever quanto: 45, 1h, 1h30',
			otherPlaceholder: '45, 1h, 1h30',
			otherLabel: 'Tempo a registar',
			otherInvalid: 'Use 1h, 90m ou 1h30m'
		}
	},
	planAdd: {
		placeholder: 'Adicionar ao plano… #número da issue ou título, e Enter',
		label: 'Adicionar ao plano por número de issue ou título',
		planTip: 'Planear esta tarefa para o dia',
		createTip: 'Criar uma tarefa local com este título e planeá-la',
		create: 'Criar tarefa «{title}»',
		newLocal: 'nova local',
		alreadyPlanned: '{ref} já está no plano',
		notImported: 'Não há nenhuma tarefa aberta com a issue {ref}. Sincronize o Project ou verifique o número.'
	},
	density: {
		label: 'Densidade da lista',
		compact: 'Compacta',
		compactTip: 'Uma linha por tarefa; cabe mais no ecrã (V D)',
		comfortable: 'Confortável',
		comfortableTip: 'Duas linhas com repositório, etiquetas, PR e checks (V D)'
	}
};
