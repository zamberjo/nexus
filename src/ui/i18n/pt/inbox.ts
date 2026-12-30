import type { Translation } from '../catalog';
import type { inbox as es } from '../es/inbox';

/** The «Tarefas» screen (/inbox): list, table, roadmap, filters and saved views. */
export const inbox: Translation<typeof es> = {
	title: 'Tarefas',
	local: 'local',
	openDetailTip: '{title} · abrir os detalhes',
	plannedToday: 'Planeada para hoje',
	layout: {
		group: 'Vista',
		tableOrRoadmap: 'Tabela ou roadmap',
		kanban: 'Kanban',
		kanbanTip: 'Ver o Kanban (V K)',
		list: 'Lista',
		listTip: 'Ver as Tarefas em lista (V L)',
		table: 'Tabela',
		tableTip: 'Ver as Tarefas em tabela (V T)',
		roadmap: 'Roadmap',
		roadmapTip: 'Ver as tarefas com data limite no calendário (V R)'
	},
	savedViews: {
		save: 'Guardar vista',
		saveTip: 'Guardar a pesquisa, os filtros e a vista com um nome; aparece na barra lateral',
		namePlaceholder: 'Nome da vista…',
		name: 'Nome da vista',
		confirm: 'Guardar',
		confirmTip: 'Guardar a vista com este nome',
		saved: 'Vista «{name}» guardada'
	},
	filters: {
		add: 'Filtro',
		addTip: 'Adicionar um filtro: repositório, etiqueta, pessoa, coluna, estado do PR…',
		filterBy: 'Filtrar por {kind}',
		toggleOther: 'Ativar ou remover o filtro «{name}»',
		back: 'Voltar aos tipos de filtro',
		remove: 'Remover filtro {name}',
		removeTip: 'Remover este filtro',
		search: 'Procurar na vista',
		searchPlaceholder: 'Procurar na vista…',
		plannedToday: 'Planeadas para hoje',
		unestimated: 'Por estimar',
		includeCompleted: 'Incluir concluídas',
		kind: {
			repo: 'repositório',
			label: 'etiqueta',
			assignee: 'responsável',
			column: 'coluna',
			pr: 'PR'
		},
		chip: {
			today: 'hoje',
			planned: 'planeadas',
			notPlanned: 'por planear',
			estimate: 'estimativa',
			unestimated: 'por estimar',
			completed: 'concluídas',
			included: 'incluídas'
		}
	},
	count: {
		tasks: '{count} {count|tarefa|tarefas}',
		dated: '{count} com data',
		estimated: 'estimadas'
	},
	group: {
		tip: 'Agrupar a lista por coluna, repositório, prioridade ou pessoa',
		label: 'Agrupar',
		by: 'Agrupar por',
		option: 'Grupo: {name}',
		none: 'Nenhum',
		column: 'Coluna',
		repo: 'Repositório',
		priority: 'Prioridade',
		assignee: 'Responsável',
		all: 'Todas',
		localTasks: 'Tarefas locais',
		noColumn: 'Sem coluna',
		unassigned: 'Por atribuir',
		expand: 'Expandir',
		fold: 'Recolher',
		toggle: '{action} {name}',
		toggleTip: '{action} o grupo',
		estimated: 'estimado'
	},
	syncBanner: {
		savedCopy: 'A mostrar a cópia das {time}',
		onReconnect: 'As alterações de coluna e prioridade são enviadas quando a ligação voltar.'
	},
	empty: {
		filteredTitle: 'Nenhuma tarefa corresponde aos filtros',
		filteredBody: 'Os filtros combinam-se: todos têm de se cumprir. Remova um para alargar a pesquisa.',
		title: 'Não há tarefas abertas',
		body: 'Ligue um Project em Definições ou crie uma tarefa local em Hoje.',
		clear: 'Limpar filtros',
		clearTip: 'Remover todos os filtros e a pesquisa',
		create: 'Criar uma tarefa em Hoje',
		createTip: 'Ir para Hoje (Alt 1)'
	},
	row: {
		select: 'Selecionar {title}',
		planDay: '+ dia',
		planDayTip: 'Planear para hoje (P)',
		unestimated: 'por estimar',
		estimated: 'estimado',
		untracked: 'sem registo',
		tracked: 'registado',
		pauseTip: 'Pausar o cronómetro desta tarefa (Ctrl .)',
		startTip: 'Cronometrar esta tarefa (Ctrl ↵)',
		pause: 'Pausar cronómetro',
		start: 'Iniciar cronómetro'
	},
	table: {
		title: 'Título',
		issue: 'Repo · n.º',
		column: 'Coluna',
		priority: 'Prioridade',
		estimate: 'Estimado',
		tracked: 'Registado',
		pr: 'PR',
		due: 'Limite',
		sortTip: 'Ordenar por {name}; outro clique inverte a ordem'
	},
	roadmap: {
		task: 'Tarefa',
		week: 'sem. {date}',
		emptyTitle: 'Nenhuma tarefa tem data limite',
		emptyBody: 'O roadmap mostra as tarefas com data limite por semanas. Arraste uma de «Sem data limite» para a sua semana ou defina a data nos detalhes.',
		dueTip: '{title} · data limite: {date}',
		undated: 'Sem data limite',
		undatedToggle: 'Recolher ou expandir «Sem data limite»',
		undatedToggleTip: 'Recolher ou expandir',
		undatedHint: 'Arraste-as para uma semana para lhes dar data',
		dragTip: 'Arraste «{title}» para uma semana para lhe dar data limite'
	},
	shortcuts: {
		move: 'navegar',
		detail: 'detalhes',
		select: 'selecionar',
		planToday: 'planear hoje',
		timer: 'cronómetro',
		density: 'densidade',
		search: 'procurar'
	},
	selection: {
		count: '{count} {count|selecionada|selecionadas}',
		moveTo: 'Mover para coluna',
		movePlaceholder: 'Mover para…',
		moved: '{count} {count|tarefa movida|tarefas movidas}',
		plan: 'Planear hoje',
		planTip: 'Planear para hoje as tarefas selecionadas',
		planned: '{count} {count|tarefa planeada|tarefas planeadas} para hoje',
		complete: 'Concluir',
		completeTip: 'Marcar como feitas as tarefas selecionadas (pode ser anulado)',
		clear: 'Limpar seleção (Esc)',
		clearTip: 'Limpar a seleção (Esc)'
	}
};
