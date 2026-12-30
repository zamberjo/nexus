import type { Translation } from '../catalog';
import type { kanban as es } from '../es/kanban';

export const kanban: Translation<typeof es> = {
	title: 'Kanban',
	views: {
		label: 'View',
		kanban: 'Kanban',
		list: 'List',
		listTip: 'Tasks as a list (V L)',
		table: 'Table',
		tableTip: 'Tasks as a table (V T)'
	},
	projectLabel: 'Project',
	legend: {
		label: 'Columns',
		title: 'Columns',
		expandTip: 'Expand the {name} column',
		foldTip: 'Fold the {name} column into a tab'
	},
	excluded: {
		showTip: 'Show the columns the import filter excludes: their tasks aren’t synced',
		hideTip: 'Hide the columns that aren’t synced (change them in Settings, in the Project’s filter)',
		show: (n: number) => `Show ${n} unsynced ${n === 1 ? 'column' : 'columns'}`,
		hide: 'Hide unsynced columns',
		notice: 'Column excluded by the filter: the task will leave Nexus on the next sync.'
	},
	sync: {
		savedCopy: 'Showing the board from {time}',
		onReconnect: 'Anything you move is saved and sent when you’re back online.'
	},
	empty: {
		title: 'You don’t follow any GitHub Project yet',
		body: 'Add one in Settings and its columns will appear here.',
		action: 'Add a Project in Settings',
		actionTip: 'Go to Settings › Projects'
	},
	column: {
		showLabel: 'Show the {name} column ({count})',
		showTip: 'Show the {name} column ({count}) (Shift →)',
		label: '{name} column',
		estimateTip: 'Total estimated in the column',
		tasksLabel: '{name} tasks',
		empty: 'No tasks',
		without: 'No column',
		withoutTasksLabel: 'tasks with no column'
	},
	card: {
		local: 'local',
		running: 'Timer running',
		openTip: '{title} · open the detail',
		sprint: 'Sprint',
		domain: 'Domain',
		comments: '{count} {count|comment|comments}',
		moveLeftTip: 'Move to the previous column; GitHub is updated on sync (Alt ←)',
		moveLeft: 'Move to the previous column',
		moveRightTip: 'Move to the next column; GitHub is updated on sync (Alt →)',
		moveRight: 'Move to the next column',
		timerTip: 'Start the timer on this task (Ctrl ↵)',
		timer: 'Start timer'
	},
	scroll: {
		position: '{shown} of {total} columns',
		previous: 'Previous columns (Shift ←)',
		next: 'Next columns (Shift →)'
	},
	footer: {
		pick: 'pick a card',
		move: 'change column',
		detail: 'detail',
		plan: 'plan today',
		timer: 'timer',
		columns: 'columns'
	},
	toast: {
		planned: '“{title}” is in today’s plan',
		moveFailed: 'Couldn’t move “{title}” to {column}: {error}'
	},
	/** Small chips shared by the board and other screens. */
	chips: {
		priorityTip: 'Priority: {name}',
		prTip: 'PR #{number} · {state} · {title}',
		moveToColumn: 'Move to column',
		noColumn: 'no column',
		sprintShort: 'S{number}'
	}
};
