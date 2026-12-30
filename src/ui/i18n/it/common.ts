import type { Translation } from '../catalog';
import type { common as es } from '../es/common';

export const common: Translation<typeof es> = {
	retry: 'Riprova',
	cancel: 'Annulla',
	close: 'Chiudi',
	localTask: 'attività locale',
	unestimated: 'da stimare',
	syncFailed: 'Sincronizzazione con GitHub non riuscita',
	syncRetryTip: 'Sincronizza di nuovo con GitHub adesso (R)',
	syncedAt: 'Sincronizzato alle {time}',
	/** Name on the space bar. */
	spaceKey: 'Spazio',
	minutesCount: (n) => (n === 1 ? '1 minuto' : `${n} minuti`)
};
