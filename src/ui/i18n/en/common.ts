import type { Translation } from '../catalog';
import type { common as es } from '../es/common';

export const common: Translation<typeof es> = {
	retry: 'Retry',
	cancel: 'Cancel',
	close: 'Close',
	localTask: 'local task',
	unestimated: 'unestimated',
	syncFailed: 'Couldn’t sync with GitHub',
	syncRetryTip: 'Sync with GitHub again now (R)',
	syncedAt: 'Synced at {time}',
	/** Name on the space bar. */
	spaceKey: 'Space',
	minutesCount: (n: number) => (n === 1 ? '1 minute' : `${n} minutes`)
};
