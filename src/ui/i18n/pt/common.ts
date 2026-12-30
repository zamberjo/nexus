import type { Translation } from '../catalog';
import type { common as es } from '../es/common';

export const common: Translation<typeof es> = {
	retry: 'Tentar de novo',
	cancel: 'Cancelar',
	close: 'Fechar',
	localTask: 'tarefa local',
	unestimated: 'por estimar',
	syncFailed: 'Não foi possível sincronizar com o GitHub',
	syncRetryTip: 'Voltar a sincronizar com o GitHub agora (R)',
	syncedAt: 'Sincronizado às {time}',
	/** Name on the space bar. */
	spaceKey: 'Espaço',
	minutesCount: (n: number) => (n === 1 ? '1 minuto' : `${n} minutos`)
};
