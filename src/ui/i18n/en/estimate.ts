import type { Translation } from '../catalog';
import type { estimate as es } from '../es/estimate';

export const estimate: Translation<typeof es> = {
	title: 'Unestimated',
	intro: 'Without an estimate, tasks don’t count towards the day’s capacity. Choose with a click or with the keys',
	introAnd: 'and',
	progress: '{done} of {total} estimated',
	sync: {
		savedCopy: 'Last synced at {time}',
		onReconnect: 'Estimates are saved here and sent to the Project field when you’re back online.'
	},
	empty: {
		title: 'Everything is estimated',
		body: 'Your open tasks already count towards the day’s capacity. New ones will appear here.',
		goToday: 'Go to Today',
		goTodayTip: 'Go to the Today screen (Alt 1)'
	},
	row: {
		estimated: 'Estimated',
		openTip: '{title} · open the detail',
		local: 'local',
		presetTip: 'Estimate at {duration}',
		presetTipWithKey: 'Estimate at {duration} ({key})',
		customPlaceholder: 'other…',
		customLabel: 'Other estimate (1h30, 45m)',
		skip: 'Skip',
		skipped: 'Skipped',
		skipTip: 'Leave it for later and move to the next one (S)',
		unskipTip: 'Bring it back (S)'
	},
	done: 'All estimated: they now count towards the day’s capacity.',
	footer: {
		move: 'move',
		estimate: 'estimate',
		custom: 'other amount',
		skip: 'skip',
		goToday: 'go to Today'
	}
};
