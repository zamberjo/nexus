import type { Translation } from '../catalog';
import type { kanban as es } from '../es/kanban';

export const kanban: Translation<typeof es> = {
	title: 'Kanban',
	views: {
		label: 'Vista',
		kanban: 'Kanban',
		list: 'Lista',
		listTip: 'Tarefas em lista (V L)',
		table: 'Tabela',
		tableTip: 'Tarefas em tabela (V T)'
	},
	projectLabel: 'Project',
	legend: {
		label: 'Colunas',
		title: 'Colunas',
		expandTip: 'Expandir a coluna {name}',
		foldTip: 'Recolher a coluna {name} num separador'
	},
	excluded: {
		showTip: 'Mostrar as colunas que o filtro de importação exclui: as suas tarefas não são sincronizadas',
		hideTip: 'Ocultar as colunas que não são sincronizadas (alteram-se em Definições, no filtro do Project)',
		show: (n: number) => `Mostrar ${n} ${n === 1 ? 'coluna' : 'colunas'} sem sincronização`,
		hide: 'Ocultar as colunas sem sincronização',
		notice: 'Coluna excluída pelo filtro: a tarefa sairá do Nexus na próxima sincronização.'
	},
	sync: {
		savedCopy: 'A mostrar o quadro das {time}',
		onReconnect: 'O que mover fica guardado e é enviado quando a ligação voltar.'
	},
	empty: {
		title: 'Ainda não segue nenhum Project do GitHub',
		body: 'Adicione um em Definições e as suas colunas aparecerão aqui.',
		action: 'Adicionar Project em Definições',
		actionTip: 'Ir para Definições › Projects'
	},
	column: {
		showLabel: 'Mostrar a coluna {name} ({count})',
		showTip: 'Mostrar a coluna {name} ({count}) (Shift →)',
		label: 'Coluna {name}',
		estimateTip: 'Soma das estimativas da coluna',
		tasksLabel: 'tarefas de {name}',
		empty: 'Sem tarefas',
		without: 'Sem coluna',
		withoutTasksLabel: 'tarefas sem coluna'
	},
	card: {
		local: 'local',
		running: 'A cronometrar',
		openTip: '{title} · abrir os detalhes',
		sprint: 'Sprint',
		domain: 'Domain',
		comments: '{count} {count|comentário|comentários}',
		moveLeftTip: 'Mover para a coluna anterior; o GitHub é atualizado ao sincronizar (Alt ←)',
		moveLeft: 'Mover para a coluna anterior',
		moveRightTip: 'Mover para a coluna seguinte; o GitHub é atualizado ao sincronizar (Alt →)',
		moveRight: 'Mover para a coluna seguinte',
		timerTip: 'Cronometrar esta tarefa (Ctrl ↵)',
		timer: 'Cronometrar'
	},
	scroll: {
		position: '{shown} de {total} colunas',
		previous: 'Colunas anteriores (Shift ←)',
		next: 'Colunas seguintes (Shift →)'
	},
	footer: {
		pick: 'escolher cartão',
		move: 'mudar de coluna',
		detail: 'detalhes',
		plan: 'planear hoje',
		timer: 'cronómetro',
		columns: 'colunas'
	},
	toast: {
		planned: '«{title}» no plano de hoje',
		moveFailed: 'Não foi possível mover «{title}» para {column}: {error}'
	},
	/** Small chips shared by the board and other screens. */
	chips: {
		priorityTip: 'Prioridade {name}',
		prTip: 'PR #{number} · {state} · {title}',
		moveToColumn: 'Mover para coluna',
		noColumn: 'sem coluna',
		sprintShort: 'S{number}'
	}
};
