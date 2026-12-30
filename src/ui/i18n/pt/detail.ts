import type { Translation } from '../catalog';
import type { detail as es } from '../es/detail';

/** Task detail (drawer and full screen) and the date and estimate pickers it uses. */
export const detail: Translation<typeof es> = {
	notFound: 'Esta tarefa não existe ou foi removida do Nexus.',
	header: {
		openOnGitHub: 'Abrir no GitHub',
		openOnGitHubTip: 'Abrir a issue no navegador (O)'
	},
	sync: {
		lead: 'Não foi possível atualizar #{number} a partir do GitHub: ',
		savedCopy: 'Está a ver a cópia das {time}',
		onReconnect: 'As suas alterações serão enviadas quando a ligação voltar.'
	},
	actions: {
		pause: 'Pausar',
		pauseTip: 'Pausar: fecha o bloco de tempo em curso (Ctrl ↵)',
		track: 'Cronometrar',
		trackTip: 'Cronometrar: abre um bloco de tempo nesta tarefa e para o cronómetro que estiver a contar (Ctrl ↵)',
		planToday: 'Para hoje',
		planTodayTip: 'Adicionar a tarefa ao plano de hoje (P)',
		plannedToday: '«{title}» no plano de hoje'
	},
	props: {
		column: 'Coluna',
		priority: 'Prioridade',
		estimate: 'Estimativa',
		dueDate: 'Data limite',
		assignees: 'Atribuída a',
		labels: 'Etiquetas'
	},
	prs: {
		title: 'Pull requests',
		link: 'Associar PR',
		linkTip: 'Escolher um dos seus PRs recentes sem issue (de qualquer repositório) para o associar a esta: aparece em «Development» e fecha-a ao fazer merge',
		recent: 'PRs recentes',
		loading: 'A procurar os seus PRs recentes…',
		linkOneTip: 'Associar {pr} a esta issue',
		noRecent: 'Não tem PRs recentes por associar a uma issue.',
		showAll: 'Mostrar todos ({count})',
		showAllTip: 'Ver também os seus PRs que já fecham outra issue',
		linkedElsewhere: 'já associado',
		empty: 'Sem PRs associados.',
		linked: '{pr} associado: aparece em «Development» na issue'
	},
	description: {
		title: 'Descrição',
		copy: 'Copiar markdown',
		copyTip: 'Copiar a descrição em markdown, tal como está escrita no GitHub (C)',
		copied: 'Markdown da descrição copiado',
		nothingToCopy: 'Esta tarefa não tem descrição para copiar',
		loadFailed: 'Não foi possível carregar do GitHub: {reason}',
		retryTip: 'Voltar a pedir a descrição e os comentários ao GitHub',
		empty: 'Sem descrição.',
		showAll: 'Mostrar tudo',
		showAllTip: 'Mostrar a descrição inteira',
		showLess: 'Mostrar menos',
		showLessTip: 'Encurtar a descrição'
	},
	comments: {
		title: 'Comentários',
		onlyRecent: 'Só aparecem os {count} mais recentes; os restantes estão no GitHub.',
		someone: 'alguém',
		copyLabel: 'Copiar o comentário em markdown',
		copyTip: 'Copiar este comentário em markdown',
		copied: 'Markdown do comentário copiado',
		empty: 'Sem comentários.',
		placeholder: 'Escreva um comentário… (Markdown)',
		inputLabel: 'Comentário',
		send: 'Comentar',
		sendTip: 'Publicar o comentário na issue do GitHub (Ctrl ↵)',
		offline: 'Não foi possível publicar: sem ligação. O texto continua aqui.',
		failed: 'Não foi possível publicar: {reason}'
	},
	copyFailed: 'Não foi possível copiar para a área de transferência',
	time: {
		title: 'Tempo',
		total: 'Tempo total',
		history: 'Histórico',
		blocks: (n: number) => (n === 1 ? '1 bloco' : `${n} blocos`),
		log: 'Registar',
		logShowTip: 'Registar tempo à mão: uma duração (45, 1h30) ou um bloco com horas exatas (I)',
		logHideTip: 'Ocultar os formulários para registar tempo (I)',
		running: 'A cronometrar',
		inThisBlock: 'neste bloco',
		vsEstimate: '{percent}% de {estimate} estimadas',
		over: ' · {over} a mais',
		quickTip: 'Registar {duration} que terminam agora',
		logged: '{duration} registados em «{title}»'
	},
	quickLog: {
		title: 'Registar',
		presetTip: 'Preencher com {duration}; depois «Registar» guarda',
		durationLabel: 'Tempo a registar',
		day: 'Dia',
		add: 'Registar',
		addTip: 'Guarda um bloco com esse tempo: hoje termina agora; noutro dia começa onde acaba o que já está registado nesse dia (ou às 09:00)',
		durationInvalid: 'escreva quanto tempo, p. ex. 45, 1h ou 1h30'
	},
	block: {
		exactHours: 'Com horas exatas',
		day: 'Dia do bloco',
		startLabel: 'Hora de início do bloco',
		endLabel: 'Hora de fim do bloco',
		notePlaceholder: 'nota',
		noteLabel: 'Nota do bloco',
		add: 'Adicionar',
		addTip: 'Adicionar este bloco ao tempo registado da tarefa',
		rangeInvalid: 'indique a hora de início e a de fim, p. ex. 9:00 e 10:30'
	},
	history: {
		today: 'Hoje',
		yesterday: 'Ontem',
		running: 'em curso',
		sourceTimer: 'cronómetro',
		sourceManual: 'manual',
		startLabel: 'Hora de início',
		endLabel: 'Hora de fim',
		noteLabel: 'Nota',
		save: 'Guardar',
		saveTip: 'Guardar o bloco corrigido',
		cancelTip: 'Descartar as alterações ao bloco',
		edit: 'Corrigir',
		editTip: 'Corrigir o dia, as horas ou a nota deste bloco',
		delete: 'Eliminar',
		deleteTip: 'Eliminar este bloco de tempo (pode ser anulado)',
		empty: 'Sem tempo registado. Cronometre ou use +15m, +30m…'
	},
	footer: {
		editedNow: 'Editada agora mesmo',
		editedAgo: 'Última edição há {age}',
		complete: 'Concluir',
		completeTip: 'Marca a tarefa como feita: sai de Pendentes, fica riscada no plano e o seu cronómetro para. Não fecha a issue no GitHub (X)',
		reopen: 'Reabrir',
		reopenTip: 'Reabrir: a tarefa volta a Pendentes (X)'
	},
	drawer: {
		label: 'Detalhes da tarefa',
		position: '{position} de {total}',
		prevLabel: 'Tarefa anterior (K)',
		prevTip: 'Tarefa anterior da lista (K)',
		nextLabel: 'Tarefa seguinte (J)',
		nextTip: 'Tarefa seguinte da lista (J)',
		expandLabel: 'Ecrã completo (F)',
		expandTip: 'Abrir os detalhes em ecrã completo (F)',
		closeLabel: 'Fechar (Esc)',
		closeTip: 'Fechar os detalhes (Esc)',
		hintOther: 'outra tarefa',
		hintScroll: 'deslocar',
		hintTimer: 'cronómetro',
		hintComplete: 'concluir',
		hintFull: 'ecrã completo',
		hintClose: 'fechar'
	},
	fullScreen: {
		back: 'Voltar',
		backTip: 'Sair do ecrã completo e voltar aonde estava (Esc)',
		collapseLabel: 'Voltar ao painel (F)',
		collapseTip: 'Voltar ao painel ou ao ecrã anterior (F)'
	},
	datePicker: {
		day: 'Dia',
		noDate: 'Sem data',
		today: 'Hoje',
		yesterday: 'Ontem',
		prevDay: 'Dia anterior',
		nextDay: 'Dia seguinte',
		openTip: 'Escolher o dia num calendário',
		calendarLabel: 'Escolher dia',
		prevMonth: 'Mês anterior',
		nextMonth: 'Mês seguinte',
		/** Monday first, comma separated. Numbered because the initials (S T Q Q S S D) repeat, and fixed blocks list them on their own. */
		weekdays: '2ª,3ª,4ª,5ª,6ª,S,D',
		clear: 'Remover',
		clearTip: 'Remover a data',
		pickToday: 'Hoje',
		pickTodayTip: 'Escolher hoje'
	},
	estimatePicker: {
		label: 'Estimativa: {value}',
		tip: 'Alterar a estimativa (e)',
		popoverLabel: 'Escolher estimativa',
		presetTip: 'Estimar em {duration} (estes botões alteram-se em Definições)',
		hours: 'Horas',
		hoursUnit: 'h',
		minutes: 'Minutos',
		minutesUnit: 'm',
		apply: 'Aplicar',
		applyTip: 'Aplicar a estimativa com as horas e os minutos escritos',
		clear: 'Por estimar',
		clearTip: 'Deixar a tarefa por estimar: não conta para a capacidade do dia'
	}
};
