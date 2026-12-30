import type { Translation } from '../catalog';
import type { settings as es } from '../es/settings';

/** Settings screens: the six subpages under /settings/<section>. */
export const settings: Translation<typeof es> = {
	title: 'Definições',
	saved: 'Guardado',
	sections: {
		appearance: { title: 'Aparência', subtitle: 'Idioma, tema e densidade das listas.' },
		preferences: { title: 'Preferências', subtitle: 'Estimativa, cronómetro e inatividade.' },
		account: { title: 'Conta do GitHub', subtitle: 'Com que conta o Nexus lê os seus Projects.' },
		projects: { title: 'Projects', subtitle: 'Os Projects do GitHub que o Nexus segue.' },
		inbox: { title: 'Inbox do GitHub', subtitle: 'Que repositórios segue e as suas pesquisas guardadas.' },
		data: { title: 'Dados', subtitle: 'Tudo fica no seu computador (local-first).' }
	},
	nav: {
		label: 'Secções das Definições',
		sectionTip: '{title}: {subtitle} ({key})',
		shortcuts: 'Atalhos de teclado',
		shortcutsTip: 'Ver todos os atalhos de teclado (?)'
	},
	unknownSection: 'Essa secção das Definições não existe.',
	needsAccount: {
		title: 'Sem conta do GitHub',
		text: 'Ligue a sua conta do GitHub para {what}. Entretanto pode usar tarefas locais.',
		connect: 'Ligar GitHub',
		connectTip: 'Ir para «Conta do GitHub» para colar um token (3)',
		forProjects: 'escolher os Projects cujas tarefas quer ver no Nexus',
		forInbox: 'ver o seu Inbox, seguir repositórios e guardar pesquisas'
	},
	language: {
		title: 'Idioma',
		help: 'A janela é recarregada ao mudá-lo. O cronómetro não para.',
		system: 'O do sistema ({language})'
	},
	theme: {
		title: 'Tema',
		help: '«Sistema» segue o tema claro ou escuro do sistema operativo.',
		system: { label: 'Sistema', hint: 'Muda com o ambiente de trabalho', tip: 'Seguir o tema claro ou escuro do sistema' },
		light: { label: 'Claro', hint: 'Fundo quente, texto escuro', tip: 'Usar sempre o tema claro' },
		dark: { label: 'Escuro', hint: 'Menos brilho à noite', tip: 'Usar sempre o tema escuro' }
	},
	density: {
		title: 'Densidade das listas',
		help: 'Aplica-se a Hoje, Tarefas e Inbox. Também pode mudá-la na própria vista.',
		compact: {
			name: 'Compacta',
			text: 'Uma linha por tarefa. Cabe mais no ecrã: ideal para rever e reordenar.',
			data: 'linha 44 px · ~17 tarefas visíveis'
		},
		comfortable: {
			name: 'Confortável',
			text: 'Duas linhas com repositório, etiquetas, PR e checks. Estimativa e tempo com mais destaque.',
			data: 'linha 64 px · ~12 tarefas visíveis'
		},
		cardTip: 'Usar a densidade {density} em todas as listas',
		perView: 'Memorizar a densidade por vista',
		perViewHelp: 'Hoje, Tarefas e Inbox podem ter cada uma a sua.',
		perViewOffTip: 'Deixar de memorizar a densidade de cada lista: todas usarão a escolhida acima',
		perViewOnTip: 'Cada lista memoriza a sua densidade quando a muda nela',
		reset: 'Repor',
		resetTip: 'Esquecer a densidade de cada lista e usar em todas a escolhida acima',
		shortcut: 'Atalho para alternar em qualquer lista'
	},
	preferences: {
		estimate: {
			title: 'Estimativa',
			helpBefore: 'As estimativas que se escolhem com um clique nas tarefas e na paleta. Separe com vírgulas: ',
			helpExample: '1h, 2h, 4h',
			helpOr: ' ou ',
			helpExample2: '90m',
			helpAfter: '.',
			presetsLabel: 'Estimativas de um clique',
			invalid: (wrong: readonly string[]) => `Não se percebe «${wrong.join('», «')}». Use horas ou minutos: 1h, 90m, 1h30.`
		},
		timer: {
			title: 'Cronómetro',
			stopOnClose: 'Parar o cronómetro ao sair do Nexus',
			stopOnCloseHelp:
				'Com o ícone na área de notificação, fechar a janela apenas a esconde: sai-se com «Sair» no respetivo menu. Se desativar esta opção, o tempo continua a contar com a app fechada até o parar.',
			idle: 'Ao voltar após algum tempo sem usar o rato nem o teclado, perguntar o que estava a fazer',
			idleFrom: 'a partir de',
			idleMinutes: 'minutos',
			idleMinutesLabel: 'Minutos sem atividade',
			idleHelp: 'Pode deixá-lo no cronómetro, descontá-lo como descanso ou registá-lo noutra tarefa.',
			idleUnavailable:
				'Este ambiente de trabalho não comunica a inatividade (lê-se do GNOME ou do ScreenSaver do freedesktop): não será feita a pergunta.'
		}
	},
	scope: {
		title: 'O que trazer do GitHub',
		help: 'As issues, os PRs e as notificações destas organizações, pessoas ou repositórios, e mais nada. Fica guardado só neste computador: noutro pode escolher de forma diferente.',
		everything: 'Tudo o que o seu token vê.',
		placeholder: 'organização ou owner/repo',
		label: 'Organização, pessoa ou repositório',
		add: 'Adicionar',
		addTip: 'Adicionar à lista; nada muda até guardar',
		suggestionTip: 'Adicionar {owner} à lista',
		remove: 'Remover {entry}',
		invalid: '«{entry}» não parece uma organização, uma pessoa nem um repositório (owner/repo).',
		consequence: 'As tarefas que ficarem de fora desaparecem do Nexus com o tempo guardado e voltam se as incluir outra vez. As suas pesquisas guardadas não são limitadas.',
		save: 'Guardar',
		saveTip: 'Aplicar e voltar a sincronizar',
		outside: 'fora do que traz',
		outsideTip: 'Não chega nada deste repositório: não está em «O que trazer do GitHub» (Conta do GitHub)'
	},
	account: {
		connection: 'Ligação',
		connectedAs: 'Conta ligada: ',
		tokenStored: 'Com um token pessoal guardado no porta-chaves do sistema.',
		disconnect: 'Desligar',
		disconnectTip: 'Desligar a conta: elimina o token do porta-chaves. As tarefas importadas mantêm-se',
		manageProjects: 'Gerir os Projects',
		manageProjectsTip: 'Escolher os Projects do GitHub que o Nexus segue (4)',
		pasteToken: 'Cole um token pessoal do GitHub. Fica guardado no porta-chaves do sistema, nunca na base de dados do Nexus.',
		tokenPlaceholder: 'ghp_…',
		connect: 'Ligar',
		connecting: 'A ligar…',
		connectTip: 'Verificar o token com o GitHub e guardá-lo no porta-chaves do sistema'
	},
	projects: {
		title: 'Projects seguidos',
		help: 'O Nexus sincroniza as suas issues e envia o tempo registado para o campo que escolher.',
		add: 'Adicionar Project',
		addTip: 'Escolher um Project do GitHub para importar as suas issues como tarefas: escolher, mapear campos e filtrar',
		emptyTitle: 'Sem Projects',
		emptyText:
			'Ainda não segue nenhum Project v2. Adicione um e as suas issues chegarão como tarefas; entretanto pode usar tarefas locais.',
		meta: 'Projects v2 · {count} {count|coluna|colunas}',
		sync: 'Sincronizar',
		syncTip: 'Transferir agora as issues do Project e enviar a coluna, a estimativa e o tempo alterados no Nexus',
		remove: 'Remover',
		removeTip: 'Deixar de seguir este Project no Nexus; no GitHub não muda nada',
		columns: 'Colunas: ',
		timeField: 'Tempo registado: {value}',
		timeNotSynced: 'não é sincronizado',
		timeSyncedIn: 'é sincronizado em {unit}',
		hours: 'horas',
		minutes: 'minutos',
		neverSynced: 'Nunca sincronizado',
		lastSynced: 'Última sincronização: {when}',
		syncResult: (r: { created: number; updated: number; removed: number; skipped: number; pushed: number }) =>
			`${r.created} ${r.created === 1 ? 'nova' : 'novas'} · ${r.updated} ${r.updated === 1 ? 'atualizada' : 'atualizadas'} · ${r.removed} ${r.removed === 1 ? 'removida' : 'removidas'} · ${r.skipped} fora do filtro${r.pushed === 0 ? '' : ` · tempo enviado em ${r.pushed}`}`,
		filterAssignedToMe: 'atribuídas a mim',
		filterAnyone: 'de qualquer pessoa',
		filterSummary: 'Importa as issues {who}',
		filterSummaryExcept: 'Importa as issues {who}, exceto em {columns}',
		saveFilter: 'Guardar filtro',
		saveFilterTip: 'Guardar que issues são importadas deste Project',
		cancelFilterTip: 'Descartar as alterações ao filtro',
		editFilter: 'alterar',
		editFilterTip: 'Alterar que issues são importadas: só as atribuídas a si e que colunas são excluídas',
		form: {
			threeSteps: 'Três passos: escolher, mapear campos e filtrar.',
			stepsLabel: 'Passos',
			steps: { choose: 'Escolher Project', map: 'Mapear campos', filter: 'Filtro' },
			chooseLegend: '1 · Escolha um Project',
			project: 'Project',
			choosePlaceholder: 'Escolha um Project…',
			byUrl: 'Não está na lista? Cole o URL',
			urlPlaceholder: 'https://github.com/orgs/…/projects/14',
			find: 'Procurar',
			findTip: 'Procurar o Project pelo seu URL do GitHub',
			inaccessibleBefore: 'O token não pode ler os Projects de {owners}. Com um token clássico é necessária a permissão ',
			inaccessibleMiddle: ' (e ',
			inaccessibleAfter: ' para escrever); com um token fine-grained, a permissão de organização «Projects» em cada organização.',
			mapLegend: '2 · Mapeie os campos',
			statusField: 'Colunas do Kanban (campo single-select)',
			fieldWithOptions: '{name} ({count} {count|opção|opções})',
			estimateField: 'Estimativa (campo numérico)',
			timeSpentField: 'Tempo registado (campo numérico)',
			doNotSync: 'Não sincronizar',
			unit: 'Unidade (estimativa e tempo)',
			filterLegend: '3 · Que tarefas entram',
			cancelTip: 'Não adicionar o Project (Esc)',
			saveTip: 'Começar a seguir o Project com este mapeamento de campos e este filtro'
		}
	},
	importFilter: {
		legend: 'Que issues são importadas como tarefas',
		onlyMine: 'Só as atribuídas a mim',
		exclude: 'Não importar as que estejam em:'
	},
	workflow: {
		title: 'Fluxo de trabalho',
		onStart: 'Ao iniciar o cronómetro, passar para',
		onComplete: 'Ao concluir, passar para',
		onReopen: 'Ao reabrir, voltar para',
		doNotMove: 'Não mover',
		priorityFrom: 'Prioridade das issues a partir de',
		noPriorityField: 'Não usar (prioridade só no Nexus)',
		currentField: 'campo atual',
		priorityOptionTip: '{name}: {level} (pela ordem no GitHub)',
		levels: { urgent: 'a mais prioritária', high: 'alta', medium: 'média', low: 'baixa' },
		rounding: 'Tempo no GitHub: arredondar a',
		minDelta: 'e não enviar alterações inferiores a',
		minutes: '{count} min',
		alwaysPush: 'nada (enviar sempre)',
		help: 'Planear uma tarefa não a move. As mudanças de coluna e o tempo são enviados ao pausar, ao concluir e ao fechar a app (nunca com o cronómetro a contar), e em cada sincronização se tiver ficado algo pendente.'
	},
	rules: {
		title: 'Regras para propor o plano',
		help: 'Que tarefas entram ao premir «Propor plano» e por que ordem. As atrasadas ou transitadas de outro dia vão sempre à frente; dentro de uma coluna manda a prioridade.',
		noColumns: 'Adicione um Project para ordenar as suas colunas.',
		first: 'Primeiro',
		firstTip: 'Propor estas antes das restantes, pela ordem da lista',
		normal: 'Normal',
		normalTip: 'Propô-las depois das primeiras',
		never: 'Nunca',
		neverTip: 'Não propor tarefas desta coluna',
		up: 'Subir «{column}»',
		ruleOf: 'Regra da coluna {column}',
		unestimated: 'Propor também tarefas por estimar',
		fallback: 'contando-as como',
		fallbackLabel: 'Duração assumida para uma tarefa por estimar',
		fallbackInvalid: 'Escreva uma duração, como 30m, 1h ou 1h30.'
	},
	blocks: {
		title: 'Blocos fixos',
		help: 'Tempo que já tem ocupado todas as semanas (a daily, o almoço). É descontado da capacidade do dia, e as propostas de plano têm-no em conta.',
		titlePlaceholder: 'Daily, almoço…',
		titleLabel: 'Nome do bloco',
		days: 'Dias da semana',
		from: 'Início',
		to: 'Fim',
		add: 'Adicionar',
		addTip: 'Reservar este tempo todas as semanas',
		remove: 'Remover «{title}»',
		timeInvalid: 'Escreva a hora de início e a de fim (9:30, 1330). O fim tem de ser posterior.',
		daysMissing: 'Escolha pelo menos um dia da semana.',
		everyDay: 'todos os dias',
		workingDays: 'de segunda a sexta'
	},
	inbox: {
		show: {
			title: 'O que é mostrado',
			hideOthersDrafts: 'Ocultar os rascunhos de outras pessoas',
			hideOthersDraftsHelp: 'Os PRs em rascunho que não são seus não aparecem nem contam no Inbox, e surgem quando são marcados como prontos para revisão. Os seus são sempre visíveis.',
			notifyUrgent: 'Avisar no ambiente de trabalho do que é urgente',
			notifyUrgentHelp: 'Quando alguém lhe fizer uma menção ou pedir uma revisão. Só avisa do que é novo, e não enquanto vê o Inbox.',
			notifyDescriptions: 'Avisar no ambiente de trabalho quando mudar a descrição de uma tarefa',
			notifyDescriptionsHelp: 'Quando outra pessoa editar a issue. A tarefa fica marcada nas listas até a abrir.'
		},
		levels: {
			silent: { label: 'Silêncio', tip: 'Só menções e pedidos de revisão' },
			releases: { label: 'Releases', tip: 'Também as releases publicadas' },
			prs: { label: 'PRs e releases', tip: 'Também os PRs novos e integrados' },
			all: { label: 'Tudo', tip: 'Também as issues novas' }
		},
		follows: {
			title: 'Repositórios que segue',
			help: 'Escolha repositórios e quanto ruído quer de cada um no Inbox do GitHub.',
			levelLabel: 'Ruído de {repo}',
			levelTip: '{label}: {tip}',
			unfollow: 'Deixar de seguir {repo}',
			empty: 'Não segue nenhum repositório. O que é seu (menções, revisões, os seus PRs) chega na mesma.',
			repoPlaceholder: 'owner/repo',
			repoLabel: 'Repositório a seguir',
			follow: 'Seguir',
			followTip: 'Seguir o repositório com «PRs e releases»',
			alwaysArrive: 'As suas menções e revisões chegam sempre, seja qual for o nível.'
		},
		searches: {
			title: 'Pesquisas guardadas',
			help: 'Cole um filtro do GitHub e guarde-o como vista própria com nome; aparece na barra lateral.',
			edit: 'Editar pesquisa {name}',
			remove: 'Remover pesquisa {name}',
			new: 'Nova pesquisa',
			editing: 'Editar pesquisa',
			queryPlaceholder: 'is:pr is:open review-requested:@me org:acme',
			queryLabel: 'Consulta do GitHub',
			namePlaceholder: 'Nome',
			nameLabel: 'Nome da pesquisa',
			checking: 'A verificar no GitHub…',
			validBefore: 'Filtro válido · ',
			validAfter: ' {count|resultado|resultados} agora',
			cancelTip: 'Deixar de editar',
			save: 'Guardar pesquisa',
			saveTip: 'Guardar a pesquisa com esse nome'
		}
	},
	reset: {
		title: 'Eliminar todos os dados',
		text: 'Elimina deste computador as tarefas, o tempo registado, os planos, os Projects configurados, as vistas guardadas e as preferências, e remove o token do GitHub do porta-chaves. O que já está no GitHub não é alterado. Não é possível anular.',
		open: 'Eliminar todos os dados…',
		openTip: 'Pede confirmação para eliminar todos os dados deste computador',
		word: 'ELIMINAR',
		confirmBefore: 'Escreva ',
		confirmAfter: ' para confirmar:',
		confirm: 'Eliminar tudo',
		confirming: 'A eliminar…',
		confirmTip: 'Eliminar tudo e reiniciar a app; não é possível anular',
		cancelTip: 'Não eliminar nada'
	}
};
