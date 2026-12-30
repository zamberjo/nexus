import type { Translation } from '../catalog';
import type { labels as es } from '../es/labels';

/** Names of domain values that several screens show. */
export const labels: Translation<typeof es> = {
	descriptionChanged: {
		by: '{editor} changed the description',
		many: '{count} descriptions have changed',
		markTip: '{editor} changed the description since you last opened the task',
		banner: '{editor} changed the description on {date}',
		someone: 'Someone'
	},
	priority: {
		urgent: 'Urgent',
		high: 'High',
		medium: 'Medium',
		low: 'Low',
		none: 'No priority'
	},
	prState: {
		draft: 'draft',
		open: 'open',
		inReview: 'in review',
		merged: 'merged',
		closed: 'closed'
	},
	hiddenComment: {
		resolved: 'Hidden: resolved',
		outdated: 'Hidden: outdated',
		offTopic: 'Hidden: off-topic',
		duplicate: 'Hidden: duplicate',
		spam: 'Hidden: spam',
		abuse: 'Hidden: abuse',
		lowQuality: 'Hidden: low quality',
		other: 'Hidden on GitHub',
		showTip: 'Show the comment, which is hidden on GitHub',
		hideTip: 'Hide the comment again'
	}
};
