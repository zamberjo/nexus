import type { Translation } from '../catalog';
import type { detail as es } from '../es/detail';

/** Task detail (drawer and full screen) and the date and estimate pickers it uses. */
export const detail: Translation<typeof es> = {
	notFound: 'This task doesn’t exist or has been removed from Nexus.',
	header: {
		openOnGitHub: 'Open on GitHub',
		openOnGitHubTip: 'Open the issue in the browser (O)'
	},
	sync: {
		lead: 'Couldn’t update #{number} from GitHub: ',
		savedCopy: 'You’re seeing the copy from {time}',
		onReconnect: 'Your changes will be sent when you’re back online.'
	},
	actions: {
		pause: 'Pause',
		pauseTip: 'Pause: closes the current time block (Ctrl ↵)',
		track: 'Start timer',
		trackTip: 'Start timer: opens a time block on this task and stops any other running timer (Ctrl ↵)',
		planToday: 'Plan today',
		planTodayTip: 'Add the task to today’s plan (P)',
		plannedToday: '“{title}” is in today’s plan'
	},
	props: {
		column: 'Column',
		priority: 'Priority',
		estimate: 'Estimate',
		dueDate: 'Due date',
		assignees: 'Assignees',
		labels: 'Labels'
	},
	prs: {
		title: 'Pull requests',
		link: 'Link PR',
		linkTip: 'Pick one of your recent unlinked PRs (from any repo) to link to this issue: it shows up under “Development” and closes the issue when merged',
		recent: 'Recent PRs',
		loading: 'Looking for your recent PRs…',
		linkOneTip: 'Link {pr} to this issue',
		noRecent: 'You have no recent PRs without a linked issue.',
		showAll: 'Show all ({count})',
		showAllTip: 'Also show your PRs that already close another issue',
		linkedElsewhere: 'already linked',
		empty: 'No linked PRs.',
		linked: '{pr} linked: it shows up under “Development” on the issue'
	},
	description: {
		title: 'Description',
		copy: 'Copy markdown',
		copyTip: 'Copy the description as markdown, exactly as written on GitHub (C)',
		copied: 'Description markdown copied',
		nothingToCopy: 'This task has no description to copy',
		loadFailed: 'Couldn’t load it from GitHub: {reason}',
		retryTip: 'Request the description and comments from GitHub again',
		empty: 'No description.',
		showAll: 'Show all',
		showAllTip: 'Show the whole description',
		showLess: 'Show less',
		showLessTip: 'Shorten the description'
	},
	comments: {
		title: 'Comments',
		onlyRecent: 'Showing the {count} most recent; the rest are on GitHub.',
		someone: 'someone',
		copyLabel: 'Copy the comment as markdown',
		copyTip: 'Copy this comment as markdown',
		copied: 'Comment markdown copied',
		empty: 'No comments.',
		placeholder: 'Write a comment… (Markdown)',
		inputLabel: 'Comment',
		send: 'Comment',
		sendTip: 'Post the comment on the GitHub issue (Ctrl ↵)',
		offline: 'Couldn’t post: you’re offline. Your text is still here.',
		failed: 'Couldn’t post: {reason}'
	},
	copyFailed: 'Couldn’t copy to the clipboard',
	time: {
		title: 'Time',
		total: 'Total time',
		history: 'History',
		blocks: (n: number) => (n === 1 ? '1 block' : `${n} blocks`),
		log: 'Log time',
		logShowTip: 'Log time by hand: a duration (45, 1h30) or a block with exact times (I)',
		logHideTip: 'Hide the time logging forms (I)',
		running: 'Timer running',
		inThisBlock: 'in this block',
		vsEstimate: '{percent}% of {estimate} estimated',
		over: ' · {over} over',
		quickTip: 'Log {duration} ending now',
		logged: '{duration} logged to “{title}”'
	},
	quickLog: {
		title: 'Log time',
		presetTip: 'Fill in {duration}; “Log” then saves it',
		durationLabel: 'Time to log',
		day: 'Day',
		add: 'Log',
		addTip: 'Saves a block with that time: today it ends now; on another day it starts where that day’s logged time ends (or at 09:00)',
		durationInvalid: 'enter how long, e.g. 45, 1h or 1h30'
	},
	block: {
		exactHours: 'With exact times',
		day: 'Block day',
		startLabel: 'Block start time',
		endLabel: 'Block end time',
		notePlaceholder: 'note',
		noteLabel: 'Block note',
		add: 'Add',
		addTip: 'Add this block to the task’s logged time',
		rangeInvalid: 'enter the start and end times, e.g. 9:00 and 10:30'
	},
	history: {
		today: 'Today',
		yesterday: 'Yesterday',
		running: 'running',
		sourceTimer: 'timer',
		sourceManual: 'manual',
		startLabel: 'Start time',
		endLabel: 'End time',
		noteLabel: 'Note',
		save: 'Save',
		saveTip: 'Save the edited block',
		cancelTip: 'Discard the changes to this block',
		edit: 'Edit',
		editTip: 'Edit this block’s day, times or note',
		delete: 'Delete',
		deleteTip: 'Delete this time block (can be undone)',
		empty: 'No time logged. Start the timer or use +15m, +30m…'
	},
	footer: {
		editedNow: 'Edited just now',
		editedAgo: 'Last edited {age} ago',
		complete: 'Complete',
		completeTip: 'Marks the task as done: it leaves Pending, is crossed out in the plan and its timer stops. It doesn’t close the issue on GitHub (X)',
		reopen: 'Reopen',
		reopenTip: 'Reopen: the task goes back to Pending (X)'
	},
	drawer: {
		label: 'Task detail',
		position: '{position} of {total}',
		prevLabel: 'Previous task (K)',
		prevTip: 'Previous task in the list (K)',
		nextLabel: 'Next task (J)',
		nextTip: 'Next task in the list (J)',
		expandLabel: 'Full screen (F)',
		expandTip: 'Open the detail in full screen (F)',
		closeLabel: 'Close (Esc)',
		closeTip: 'Close the detail (Esc)',
		hintOther: 'other task',
		hintScroll: 'scroll',
		hintTimer: 'timer',
		hintComplete: 'complete',
		hintFull: 'full screen',
		hintClose: 'close'
	},
	fullScreen: {
		back: 'Back',
		backTip: 'Leave full screen and go back to where you were (Esc)',
		collapseLabel: 'Back to the panel (F)',
		collapseTip: 'Back to the panel or the previous screen (F)'
	},
	datePicker: {
		day: 'Day',
		noDate: 'No date',
		today: 'Today',
		yesterday: 'Yesterday',
		prevDay: 'Previous day',
		nextDay: 'Next day',
		openTip: 'Pick the day in a calendar',
		calendarLabel: 'Pick a day',
		prevMonth: 'Previous month',
		nextMonth: 'Next month',
		/** Monday-first weekday initials, comma separated. */
		weekdays: 'Mo,Tu,We,Th,Fr,Sa,Su',
		clear: 'Clear',
		clearTip: 'Clear the date',
		pickToday: 'Today',
		pickTodayTip: 'Pick today'
	},
	estimatePicker: {
		label: 'Estimate: {value}',
		tip: 'Change the estimate (e)',
		popoverLabel: 'Pick an estimate',
		presetTip: 'Estimate at {duration} (you can change these presets in Settings)',
		hours: 'Hours',
		hoursUnit: 'h',
		minutes: 'Minutes',
		minutesUnit: 'm',
		apply: 'Set',
		applyTip: 'Set the estimate to the hours and minutes entered',
		clear: 'Unestimated',
		clearTip: 'Leave the task unestimated: it doesn’t count towards the day’s capacity'
	}
};
