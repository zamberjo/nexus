import type { Translation } from '../catalog';
import type { common as es } from '../es/common';

export const common: Translation<typeof es> = {
	retry: 'Réessayer',
	cancel: 'Annuler',
	close: 'Fermer',
	localTask: 'tâche locale',
	unestimated: 'à estimer',
	syncFailed: 'Échec de la synchronisation avec GitHub',
	syncRetryTip: 'Relancer la synchronisation avec GitHub maintenant (R)',
	syncedAt: 'Synchronisé à {time}',
	/** Name on the space bar. */
	spaceKey: 'Espace',
	minutesCount: (n: number) => (n < 2 ? `${n} minute` : `${n} minutes`)
};
