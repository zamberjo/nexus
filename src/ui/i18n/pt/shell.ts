import type { Translation } from '../catalog';
import type { shell as es } from '../es/shell';

/** The app shell and what every screen shares: sidebar, top bar, palette, shortcuts help, toasts, timer, idle prompt, tray and error messages. */
export const shell: Translation<typeof es> = {
	appName: 'Nexus',
	/** Reference shown for a task that has no GitHub issue. */
	localReference: 'local',
	sidebar: {
		expand: 'Expandir barra lateral (Ctrl B)',
		collapse: 'Recolher barra lateral (Ctrl B)',
		toggleTip: 'Ocultar ou mostrar a barra lateral (Ctrl B)',
		searchTip: 'Procurar tarefas ou executar comandos (Ctrl K)',
		searchAria: 'Procurar ou executar (Ctrl K)',
		search: 'Procurar ou executar…',
		accountConnected: 'GitHub ligado',
		accountDisconnected: 'GitHub não ligado'
	},
	nav: {
		today: 'Hoje',
		todayTip: 'Hoje (Alt 1)',
		week: 'Semana',
		weekTip: 'Planear a semana ou o sprint (Alt 6)',
		inbox: 'Tarefas',
		inboxTip: 'Tarefas (Alt 2)',
		github: 'Inbox',
		githubTip: 'Inbox do GitHub: o que lhe pedem, os seus PRs e o que segue (Alt 4)',
		githubCountsTip: (urgent: number, unread: number) => `Inbox · ${urgent} ${urgent === 1 ? 'urgente' : 'urgentes'} · ${unread} por ler (Alt 4)`,
		githubUrgentAria: 'Inbox, {count} {count|urgente|urgentes}',
		githubGroupTip: 'Ver só «{title}» ({number})',
		unestimated: 'Por estimar',
		unestimatedTip: 'Estimar as suas tarefas sem estimativa (Alt 5)',
		unestimatedCountTip: '{count} {count|tarefa sua|tarefas suas} por estimar: não {count|conta|contam} para a capacidade do dia (Alt 5)',
		projects: 'Projects',
		kanban: 'Kanban',
		kanbanTip: 'Kanban (Alt 3)',
		projectTip: 'Kanban de {owner} · {title}',
		savedSearches: 'Pesquisas guardadas',
		newSearch: 'Nova pesquisa guardada',
		newSearchTip: 'Nova pesquisa guardada (em Definições)',
		savedSearchTip: 'Pesquisa guardada «{name}»: {query}',
		savedViews: 'Vistas guardadas',
		savedViewTip: 'Vista guardada «{name}»',
		deleteViewTip: 'Eliminar esta vista guardada (as tarefas não são alteradas)',
		deleteViewAria: 'Eliminar a vista {name}',
		viewDeleted: 'Vista «{name}» eliminada',
		settings: 'Definições',
		settingsTip: 'Definições (Ctrl ,)'
	},
	update: {
		notice: 'Nova versão',
		noticeTip: 'O Nexus {version} está disponível: ver as novidades e atualizar',
		title: 'O Nexus {version} está disponível',
		noNotes: 'Esta versão não traz notas.',
		how: 'O Nexus transfere o instalador, verifica que é o que o GitHub publicou e instala-o. O sistema vai pedir-lhe autorização. Os seus dados são mantidos.',
		manual: 'Esta instalação não pode ser atualizada a partir da app: transfira o ficheiro na página da versão.',
		install: 'Transferir e instalar',
		installTip: 'Transferir esta versão e instalá-la',
		downloading: 'A transferir…',
		installing: 'A instalar… Se o sistema pedir a palavra-passe, escreva-a para continuar.',
		percent: '{percent} %',
		progressLabel: 'Progresso da atualização',
		installed: 'A nova versão está instalada. Saia do Nexus e volte a abri-lo: até lá continua em execução a anterior, mesmo que feche a janela.',
		opened: 'O instalador está aberto. Quando terminar, saia do Nexus e volte a abri-lo: até lá continua em execução a versão anterior, mesmo que feche a janela.',
		quit: 'Sair do Nexus',
		quitTip: 'Parar o cronómetro se for o caso, sincronizar e sair por completo',
		page: 'Ver no GitHub',
		pageTip: 'Abrir a página desta versão no GitHub, no navegador',
		close: 'Fechar',
		closeTip: 'Fechar (Esc). O aviso fica na barra lateral'
	},
	crumb: {
		today: 'Hoje',
		week: 'Semana',
		inbox: 'Tarefas',
		projects: 'Projects',
		kanban: 'Kanban',
		github: 'Inbox',
		savedSearches: 'Pesquisas guardadas',
		settings: 'Definições',
		task: 'Tarefa'
	},
	sync: {
		running: 'A sincronizar…'
	},
	palette: {
		aria: 'Paleta de comandos',
		tabsAria: 'Tipo de resultado',
		tabs: {
			all: 'Tudo',
			tasks: 'Tarefas',
			actions: 'Ações',
			nav: 'Ir para'
		},
		tabTip: 'Ver {what} (Tab muda de separador)',
		allResults: 'todos os resultados',
		commands: {
			goToday: 'Ir para Hoje',
			goWeek: 'Ir para Semana',
			goInbox: 'Ir para Tarefas',
			goKanban: 'Ir para Kanban',
			goGitHub: 'Ir para Inbox do GitHub',
			goEstimate: 'Ir para Por estimar',
			goSettings: 'Ir para Definições',
			lightTheme: 'Mudar para o tema claro',
			darkTheme: 'Mudar para o tema escuro',
			sync: 'Sincronizar com o GitHub',
			resumeTimer: 'Retomar cronómetro',
			pauseTimer: 'Pausar cronómetro',
			help: 'Atalhos de teclado',
			create: 'Criar tarefa «{title}»'
		},
		actions: {
			open: 'Abrir no painel',
			timer: 'Cronometrar',
			plan: 'Planear para hoje',
			move: 'Mover para coluna…',
			assign: 'Atribuir a…',
			github: 'Abrir no GitHub',
			estimate: 'Estimar…'
		},
		assignHint: {
			remove: 'remover',
			add: 'atribuir'
		},
		estimateNone: 'Por estimar',
		estimateTyped: '{minutes} minutos ({duration})',
		modes: {
			move: 'Mover para coluna',
			assign: 'Atribuir a',
			estimate: 'Estimar'
		},
		sections: {
			openTasks: 'Tarefas abertas',
			tasks: 'Tarefas · {count}',
			actionsOn: 'Ações sobre «{title}»',
			nav: 'Ir para',
			commands: 'Comandos'
		},
		placeholder: {
			root: 'Procure tarefas (#42, repo:acme/api, status:"In Progress") ou escreva uma ação…',
			estimate: 'Minutos, ou escolha uma opção…',
			filter: 'Filtrar…'
		},
		searching: 'A procurar…',
		noResults: 'Sem resultados para «{query}»',
		empty: 'Nada para escolher aqui.',
		tips: {
			title: 'Experimente',
			goTo: '«Ir para…» Hoje, Tarefas, Kanban, Inbox ou Definições',
			syntax: '#número para saltar para uma issue, repo:owner/nome ou status:"In Progress"'
		},
		preview: {
			estimated: 'Estimado',
			now: 'Agora',
			tracking: 'a cronometrar'
		},
		footer: {
			navigate: 'navegar',
			open: 'abrir',
			apply: 'aplicar',
			timer: 'cronometrar',
			plan: 'planear hoje',
			filter: 'filtrar por tipo',
			close: 'fechar',
			back: 'voltar'
		}
	},
	shortcutsHelp: {
		title: 'Atalhos de teclado',
		closeTip: 'Fechar a ajuda (Esc)',
		note: 'As teclas simples não contam enquanto escreve num campo.',
		onlyThisTip: 'Ver só os atalhos deste ecrã',
		allTip: 'Ver também os atalhos dos restantes ecrãs',
		hideOthers: 'Ocultar os de outros ecrãs',
		showOthers: 'Ver os de outros ecrãs ({count})'
	},
	shortcuts: {
		global: {
			title: 'Em qualquer ecrã',
			palette: 'Paleta de comandos',
			today: 'Ir para Hoje',
			inbox: 'Ir para Tarefas',
			kanban: 'Ir para o Kanban',
			github: 'Ir para o Inbox do GitHub',
			estimate: 'Ir para «Por estimar»',
			week: 'Ir para a semana',
			settings: 'Definições',
			timer: 'Pausar ou retomar o cronómetro',
			sidebar: 'Ocultar ou mostrar a barra lateral',
			undo: 'Anular a última ação',
			help: 'Esta ajuda'
		},
		today: {
			title: 'Hoje',
			next: 'Tarefa seguinte (também ↓)',
			previous: 'Tarefa anterior (também ↑)',
			open: 'Abrir os detalhes',
			timer: 'Cronometrar a selecionada',
			log: 'Registar tempo (1 +15 min · 2 +30 min · 3 +1 h · T outra)',
			day: 'Dia anterior (→ seguinte)',
			retry: 'Repetir a sincronização se falhou',
			complete: 'Concluir ou reabrir',
			plan: 'Planear ou remover do dia',
			estimate: 'Estimar',
			github: 'Abrir a issue no GitHub',
			capacity: 'Editar a capacidade do dia',
			reorder: 'Subir no plano (Alt+↓ desce)',
			density: 'Alternar densidade compacta / confortável'
		},
		week: {
			title: 'Semana',
			next: 'Cartão seguinte (K, anterior)',
			move: 'Passar o cartão para o dia seguinte (←, para o anterior)',
			weekday: 'Planeá-lo para segunda-feira (2 terça… 7 domingo)',
			remove: 'Removê-lo do seu dia',
			open: 'Abrir os detalhes',
			timer: 'Cronometrar ou pausar',
			complete: 'Concluir ou reabrir',
			period: 'Período seguinte (←, anterior)',
			kinds: 'Ver a semana (S, o sprint)',
			today: 'Voltar a hoje',
			search: 'Procurar nas tarefas por planear'
		},
		inbox: {
			title: 'Tarefas',
			next: 'Seguinte (K, anterior)',
			open: 'Abrir no painel',
			github: 'Abrir a issue no GitHub',
			select: 'Selecionar para ações em lote',
			search: 'Procurar',
			views: 'Lista (V T tabela, V R roadmap, V K Kanban)',
			density: 'Alternar densidade compacta / confortável',
			clearSelection: 'Limpar a seleção'
		},
		github: {
			title: 'Inbox do GitHub',
			next: 'Seguinte (K, anterior)',
			open: 'Abrir os detalhes',
			github: 'Abrir no GitHub',
			done: 'Marcar como feito (Shift+E, o seu repositório; Alt+E, todo o grupo)',
			snooze: 'Adiar (1 tarde · 2 amanhã · 3 semana · 4 escolher)',
			mute: 'Silenciar a conversa',
			read: 'Marcar como lido ou não lido (Shift+U, o seu repositório; Alt+U, todo o grupo)',
			plan: 'Planear hoje (num PR, a issue que fecha)',
			issue: 'Abrir a issue que o PR fecha',
			timer: 'Cronometrar (se já for tarefa)',
			group: 'Filtrar por grupo (2, 3, 4; outra vez, todos)',
			layout: 'Agrupada (V L, lista densa)',
			search: 'Procurar',
			reply: 'Atualizar o Inbox (com os detalhes abertos, responder)',
			close: 'Fechar os detalhes'
		},
		estimate: {
			title: 'Por estimar',
			next: 'Tarefa seguinte (K, anterior)',
			preset: 'Primeira estimativa de um clique (2, 3… as seguintes)',
			other: 'Escrever outra duração (1h30, 45m)',
			skip: 'Saltar a tarefa e passar à seguinte',
			open: 'Abrir os detalhes'
		},
		kanban: {
			title: 'Kanban',
			move: 'Mover o cartão com foco para a coluna anterior (Alt → seguinte)',
			open: 'Abrir o cartão',
			timer: 'Cronometrar o cartão',
			plan: 'Planear o cartão para hoje',
			columns: 'Colunas seguintes ou expandir a recolhida (Shift ← anteriores)',
			github: 'Abrir a issue no GitHub'
		},
		detail: {
			title: 'Detalhes de uma tarefa',
			next: 'Tarefa seguinte (K, anterior)',
			scroll: 'Descer nos detalhes (↑, subir; Page Down e Page Up, um ecrã; Home e End)',
			timer: 'Cronometrar ou pausar (também Ctrl+↵)',
			deepWork: 'Deep Work: só esta tarefa, com contagem decrescente',
			copy: 'Copiar a descrição em markdown',
			plan: 'Adicionar ao plano de hoje',
			log: 'Registar tempo à mão',
			complete: 'Concluir ou reabrir',
			github: 'Abrir a issue no GitHub',
			fullScreen: 'Ecrã completo',
			close: 'Fechar (em ecrã completo, F ou Esc volta ao painel)'
		},
		settings: {
			title: 'Definições',
			sections: 'Aparência (2 Preferências, 3 Conta, 4 Projects, 5 Inbox, 6 Dados)'
		},
		palette: {
			title: 'Paleta de comandos',
			open: 'Abrir a tarefa ou escolher',
			timer: 'Cronometrar a tarefa',
			plan: 'Planeá-la para hoje',
			create: 'Criar uma tarefa com o texto escrito',
			filter: 'Filtrar por tipo: tudo, tarefas, ações ou ecrãs',
			back: 'Voltar atrás ou fechar'
		}
	},
	toasts: {
		undo: 'Anular',
		undoTip: 'Anular a ação (Ctrl Z)',
		closeTip: 'Fechar o aviso',
		closeAria: 'Fechar aviso'
	},
	undo: {
		moved: 'Movida para {column}',
		unplanned: 'Removida do plano',
		completed: 'Tarefa concluída',
		completedTitle: 'Concluída «{title}»',
		blockDeleted: 'Bloco eliminado',
		completedMany: '{count} {count|tarefa concluída|tarefas concluídas}'
	},
	timer: {
		openTaskTip: 'Abrir a tarefa cronometrada',
		pauseAria: 'Pausar cronómetro (Ctrl .)',
		pauseTip: 'Pausar: fecha o bloco de tempo em curso (Ctrl .)',
		resumeTip: 'Retomar: abre outro bloco na última tarefa cronometrada (Ctrl .)',
		startTip: 'Iniciar o cronómetro da tarefa aberta (Ctrl .)',
		resume: 'Retomar',
		start: 'Iniciar esta'
	},
	idle: {
		/** Split around the minutes: «Esteve <minutes> sem atividade». */
		titleBefore: 'Esteve',
		titleAfter: 'sem atividade',
		/** Split around the times: «Das <from> às <to>. O que estava a fazer?». */
		from: 'Das',
		to: 'às',
		question: '. O que estava a fazer?',
		keepTip: 'Este tempo conta para a tarefa do cronómetro (Esc)',
		keep: 'Continuava com «{title}»',
		keepHint: 'Este tempo conta no cronómetro',
		breakTip: 'Este tempo não conta: é descontado do cronómetro',
		break: 'Foi uma pausa',
		breakHintRunning: 'É descontado do cronómetro',
		breakHintStopped: 'Não é registado em nada',
		assignTitle: 'Registá-lo numa tarefa',
		searchPlaceholder: 'Procurar: #número ou título',
		searchAria: 'Procurar tarefa',
		taskTip: 'Registar este tempo nesta tarefa como um bloco manual',
		emptyPlan: 'Não há tarefas no plano de hoje: procure uma.',
		noMatch: 'Nenhuma tarefa aberta corresponde.'
	},
	tray: {
		pause: 'Pausar',
		/** Rust replaces `{title}` with the running task's title, shortened. */
		complete: 'Concluir «{title}»',
		stopped: 'Nenhum cronómetro a contar',
		resume: 'Retomar a última tarefa',
		plan: 'Plano de hoje',
		open: 'Abrir o Nexus',
		quit: 'Sair',
		inbox: (n: number) => `Inbox: ${n} ${n === 1 ? 'urgente' : 'urgentes'}`
	},
	age: {
		now: 'agora',
		minutes: '{count} min',
		hours: '{count} h',
		days: '{count} d'
	},
	errors: {
		validation: 'Dado inválido: {detail}',
		githubAuth: 'O GitHub rejeitou o token. Verifique se não expirou e se tem as permissões read:project e repo.',
		githubNotConnected: 'Ligue a sua conta do GitHub em Definições.',
		githubRateLimit: 'O GitHub limitou os pedidos. Tente de novo a partir das {time}.',
		network: 'Não é possível ligar ao GitHub. Verifique a sua ligação à internet.',
		githubForbidden:
			'O token não tem permissão para ler isto no GitHub. Um token clássico precisa de read:project e repo; um token fine-grained, de acesso à organização e da permissão «Projects».',
		githubUnavailable: 'O GitHub não conseguiu responder a tempo (foram feitas várias tentativas). Volte a sincronizar daqui a pouco.',
		githubUnexpected: 'O GitHub respondeu algo inesperado: {detail}',
		projectAlreadyConfigured: 'Esse Project já está configurado. Remova-o primeiro se quiser alterar o mapeamento.',
		notFound: 'Não encontrado: pode ter sido eliminado ou o token pode já não ter acesso.',
		taskNotLinked: 'É uma tarefa local: não tem issue no GitHub.',
		browserOpen: 'Não foi possível abrir o navegador: {detail}',
		storage: 'Não foi possível guardar neste computador: {detail}',
		updateRejected: 'O instalador transferido não coincide com o que o GitHub publicou, por isso não foi instalado. Tente de novo ou transfira-o na página da versão.',
		updateFailed: 'Não foi possível instalar: {detail}'
	}
};
