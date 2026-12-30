import type { Translation } from '../catalog';
import type { inbox as es } from '../es/inbox';

/** The “Tasks” screen (/inbox): list, table, roadmap, filters and saved views. */
export const inbox: Translation<typeof es> = {
	title: 'Tasks',
	local: 'local',
	openDetailTip: '{title} · open the detail',
	plannedToday: 'Planned for today',
	layout: {
		group: 'View',
		tableOrRoadmap: 'Table or roadmap',
		kanban: 'Kanban',
		kanbanTip: 'Show the Kanban (V K)',
		list: 'List',
		listTip: 'Show Tasks as a list (V L)',
		table: 'Table',
		tableTip: 'Show Tasks as a table (V T)',
		roadmap: 'Roadmap',
		roadmapTip: 'Show tasks with a due date on the calendar (V R)'
	},
	savedViews: {
		save: 'Save view',
		saveTip: 'Save the search, filters and view under a name; it appears in the sidebar',
		namePlaceholder: 'View name…',
		name: 'View name',
		confirm: 'Save',
		confirmTip: 'Save the view with this name',
		saved: 'View “{name}” saved'
	},
	filters: {
		add: 'Filter',
		addTip: 'Add a filter: repository, label, person, column, PR state…',
		filterBy: 'Filter by {kind}',
		toggleOther: 'Turn the “{name}” filter on or off',
		back: 'Back to filter types',
		remove: 'Remove filter {name}',
		removeTip: 'Remove this filter',
		search: 'Search this view',
		searchPlaceholder: 'Search this view…',
		plannedToday: 'Planned today',
		unestimated: 'Unestimated',
		includeCompleted: 'Include completed',
		kind: {
			repo: 'repo',
			label: 'label',
			assignee: 'assignee',
			column: 'column',
			pr: 'PR'
		},
		chip: {
			today: 'today',
			planned: 'planned',
			notPlanned: 'not planned',
			estimate: 'estimate',
			unestimated: 'unestimated',
			completed: 'completed',
			included: 'included'
		}
	},
	count: {
		tasks: '{count} {count|task|tasks}',
		dated: '{count} with a date',
		estimated: 'estimated'
	},
	group: {
		tip: 'Group the list by column, repository, priority or person',
		label: 'Group',
		by: 'Group by',
		/** Not “By {name}”: one of the names is “none”. */
		option: 'Group: {name}',
		none: 'None',
		column: 'Column',
		repo: 'Repository',
		priority: 'Priority',
		assignee: 'Assignee',
		all: 'All',
		localTasks: 'Local tasks',
		noColumn: 'No column',
		unassigned: 'Unassigned',
		expand: 'Expand',
		fold: 'Collapse',
		toggle: '{action} {name}',
		toggleTip: '{action} the group',
		estimated: 'estimated'
	},
	syncBanner: {
		savedCopy: 'Showing the copy from {time}',
		onReconnect: 'Column and priority changes are sent when you’re back online.'
	},
	empty: {
		filteredTitle: 'No tasks match the filters',
		filteredBody: 'Filters are combined: a task has to match them all. Remove one to widen the search.',
		title: 'No open tasks',
		body: 'Connect a Project in Settings or create a local task in Today.',
		clear: 'Clear filters',
		clearTip: 'Clear all filters and the search',
		create: 'Create a task in Today',
		createTip: 'Go to Today (Alt 1)'
	},
	row: {
		select: 'Select {title}',
		planDay: '+ day',
		planDayTip: 'Plan for today (P)',
		unestimated: 'unestimated',
		estimated: 'estimated',
		untracked: 'not logged',
		tracked: 'logged',
		pauseTip: 'Pause this task’s timer (Ctrl .)',
		startTip: 'Start the timer on this task (Ctrl ↵)',
		pause: 'Pause timer',
		start: 'Start timer'
	},
	table: {
		title: 'Title',
		issue: 'Repo · no.',
		column: 'Column',
		priority: 'Priority',
		estimate: 'Estimate',
		tracked: 'Logged',
		pr: 'PR',
		due: 'Due',
		sortTip: 'Sort by {name}; click again to reverse the order'
	},
	roadmap: {
		task: 'Task',
		week: 'wk {date}',
		emptyTitle: 'No tasks have a due date',
		emptyBody: 'The roadmap shows tasks with a due date by week. Drag one from “No due date” to its week or set the date in its detail.',
		dueTip: '{title} · due {date}',
		undated: 'No due date',
		undatedToggle: 'Expand or collapse “No due date”',
		undatedToggleTip: 'Expand or collapse',
		undatedHint: 'Drag them to a week to give them a date',
		dragTip: 'Drag “{title}” to a week to give it a due date'
	},
	shortcuts: {
		move: 'move',
		detail: 'detail',
		select: 'select',
		planToday: 'plan today',
		timer: 'timer',
		density: 'density',
		search: 'search'
	},
	selection: {
		count: '{count} selected',
		moveTo: 'Move to column',
		movePlaceholder: 'Move to…',
		moved: '{count} {count|task|tasks} moved',
		plan: 'Plan today',
		planTip: 'Plan the selected tasks for today',
		planned: '{count} {count|task|tasks} planned today',
		complete: 'Complete',
		completeTip: 'Mark the selected tasks as done (can be undone)',
		clear: 'Clear selection (Esc)',
		clearTip: 'Clear the selection (Esc)'
	}
};
