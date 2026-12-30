import type { Translation } from '../catalog';
import type { deepWork as es } from '../es/deepWork';

/** Deep Work: the full-window session and its scripts in Settings. */
export const deepWork: Translation<typeof es> = {
	name: 'Deep Work',
	intro: 'Só esta tarefa no ecrã e sem avisos do Inbox até o tempo acabar. Durante quanto tempo?',
	minutes: '{minutes} min',
	startTip: 'Começar uma sessão de {minutes} minutos e cronometrar a tarefa',
	stop: 'Terminar antes',
	stopTip: 'Acabar já a sessão. O cronómetro continua a contar',
	finished: 'Passaram os {minutes} minutos. O cronómetro continua a contar: faça outra sessão, pare-o para descansar ou volte à app.',
	pause: 'Parar e descansar',
	pauseTip: 'Parar o cronómetro e sair',
	leave: 'Sair',
	leaveTip: 'Voltar à app sem mexer no cronómetro (Esc)',
	notification: 'Sessão de {minutes} minutos terminada',
	hookFailed: 'Não foi possível executar o script de Deep Work: {error}',
	open: 'Deep Work',
	openTip: 'Trabalhar só nesta tarefa, em janela completa e com contagem decrescente (D)',
	settings: {
		title: 'Scripts de Deep Work',
		help: 'O Nexus executa estes scripts seus ao começar e ao terminar uma sessão, para silenciar o chat, mudar o seu estado ou chamar um webhook com curl. Crie-os nesta pasta com permissão de execução:',
		found: 'pronto',
		missing: 'não existe ou não é executável',
		variables: 'Recebem NEXUS_TASK_TITLE, NEXUS_TASK_REFERENCE e NEXUS_MINUTES como variáveis de ambiente.'
	}
};
