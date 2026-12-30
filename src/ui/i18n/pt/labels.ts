import type { Translation } from '../catalog';
import type { labels as es } from '../es/labels';

/** Names of domain values that several screens show. */
export const labels: Translation<typeof es> = {
	descriptionChanged: {
		by: '{editor} alterou a descrição',
		many: '{count} descrições foram alteradas',
		markTip: '{editor} alterou a descrição desde a última vez que abriu a tarefa',
		banner: '{editor} alterou a descrição em {date}',
		someone: 'Alguém'
	},
	priority: {
		urgent: 'Urgente',
		high: 'Alta',
		medium: 'Média',
		low: 'Baixa',
		none: 'Sem prioridade'
	},
	prState: {
		draft: 'rascunho',
		open: 'aberto',
		inReview: 'em revisão',
		merged: 'integrado',
		closed: 'fechado'
	},
	hiddenComment: {
		resolved: 'Oculto: resolvido',
		outdated: 'Oculto: desatualizado',
		offTopic: 'Oculto: fora do tema',
		duplicate: 'Oculto: duplicado',
		spam: 'Oculto: spam',
		abuse: 'Oculto: ofensivo',
		lowQuality: 'Oculto: baixa qualidade',
		other: 'Oculto no GitHub',
		showTip: 'Ver o comentário, que está oculto no GitHub',
		hideTip: 'Voltar a ocultar o comentário'
	}
};
