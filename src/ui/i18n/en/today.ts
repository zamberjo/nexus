import type { Translation } from '../catalog';
import type { today as es } from '../es/today';

/** The “Today” screen: day plan, capacity, proposal, pending tasks and their rows. */
export const today: Translation<typeof es> = {
	status: {
		opening: 'opening the database…',
		noDatabase: 'no database: {message}',
		loaded: (isToday: boolean, date: string, count: number, capacity: string) =>
			`${isToday ? 'today ' : ''}${date} · ${count} ${count === 1 ? 'task' : 'tasks'} · ${capacity} capacity`
	},
	dayLabel: {
		today: 'today',
		other: 'that day'
	},
	header: {
		today: 'Today',
		day: 'Day',
		prevTip: 'Show the previous day’s plan (←)',
		prev: 'Previous day',
		todayTip: 'Back to today’s plan',
		todayButton: 'today',
		nextTip: 'Show the next day’s plan (→)',
		next: 'Next day'
	},
	propose: {
		button: 'Propose plan',
		tip: 'Proposes which tasks fit in the day’s capacity, based on their column and estimate; you then accept or discard it'
	},
	sync: {
		savedCopy: 'Showing what was saved at {time}',
		onReconnect: 'Logged time is sent when you’re back online; everything else works offline.'
	},
	capacity: {
		planned: 'Planned',
		capacity: 'Capacity',
		input: 'Day’s capacity in hours (c)',
		hoursUnit: 'h',
		reserved: 'Reserved',
		reservedTip: 'Fixed blocks on this day: {blocks}. They are taken off the capacity; change them in Settings › Preferences',
		tracked: 'Logged {day}',
		overload: '{amount} over',
		remaining: 'Room for {amount} more'
	},
	proposal: {
		title: 'Proposed plan',
		nothingFits: 'No estimated tasks fit in what’s left of the day.',
		summary: '{count} {count|task fits|tasks fit}; {remaining} would be left free.',
		doesNotFit: 'doesn’t fit',
		accept: 'Accept',
		acceptTip: 'Add the proposed tasks to the day’s plan',
		discard: 'Discard',
		discardTip: 'Discard the proposal and leave the plan as it is'
	},
	plan: {
		title: 'Day plan',
		count: (n: number) => (n === 1 ? '1 task' : `${n} tasks`),
		reorder: 'Reorder',
		emptyTitle: 'Your day has no plan yet',
		emptyHint: 'Press P on a task in Pending, or let Nexus propose a plan that fits in your {capacity}.',
		addTask: 'Add task',
		addTaskTip: 'Type an issue number or a task title to add it to the plan',
		remove: 'Remove from plan (P)',
		removeTip: 'Remove from this day’s plan; the task stays in Pending (P)'
	},
	columns: {
		task: 'Task',
		id: 'ID',
		column: 'Column',
		pr: 'PR',
		estimated: 'Estimate',
		tracked: 'Logged'
	},
	pending: {
		title: 'Pending',
		count: '{count} open and unplanned',
		newPlaceholder: 'New pending task… type the title and press Enter',
		newLabel: 'New pending task',
		plan: '+ day',
		planTip: 'Plan for this day (P)',
		empty: 'No pending tasks outside the plan. Type above to add one.'
	},
	shortcuts: {
		move: 'move',
		detail: 'detail',
		timer: 'timer',
		complete: 'complete',
		plan: 'plan / remove',
		estimate: 'estimate',
		log: 'log time'
	},
	completed: 'Completed (x)',
	row: {
		local: 'local',
		openDetail: '{title} · open the detail',
		comments: '{count} {count|comment|comments} on GitHub',
		estimated: 'estimated',
		untracked: 'not logged',
		tracked: 'logged',
		trackedTip: (day: string, total: string | null) => `Logged ${day}${total === null ? '' : ` · ${total} in total`}`,
		timerPauseTip: 'Pause this task’s timer (Ctrl .)',
		timerStartTip: 'Start the timer on this task; stops any other running timer (Ctrl ↵)',
		timerPause: 'Pause timer',
		timerStart: 'Start timer',
		logMenu: {
			button: 'Log time (I)',
			buttonTip: 'Log time: +15 min, +30 min, +1 h or another amount (I)',
			label: 'Log time',
			presetTip: 'Log {amount} ending now',
			preset: (minutes: number) => (minutes === 60 ? '+1 h' : `+${minutes} min`),
			other: 'Other amount…',
			otherTip: 'Type how long: 45, 1h, 1h30',
			otherPlaceholder: '45, 1h, 1h30',
			otherLabel: 'Time to log',
			otherInvalid: 'Use 1h, 90m or 1h30m'
		}
	},
	planAdd: {
		placeholder: 'Add to plan… issue #number or title, then Enter',
		label: 'Add to the plan by issue number or title',
		planTip: 'Plan this task for the day',
		createTip: 'Create a local task with this title and plan it',
		create: 'Create task “{title}”',
		newLocal: 'new local',
		alreadyPlanned: '{ref} is already in the plan',
		notImported: 'No open task has the issue {ref}. Sync the Project or check the number.'
	},
	density: {
		label: 'List density',
		compact: 'Compact',
		compactTip: 'One line per task; more fits on screen (V D)',
		comfortable: 'Comfortable',
		comfortableTip: 'Two lines with repo, labels, PR and checks (V D)'
	}
};
