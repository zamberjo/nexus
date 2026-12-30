import type { Translation } from '../catalog';
import type { shell as es } from '../es/shell';

/** The app shell and what every screen shares: sidebar, top bar, palette, shortcuts help, toasts, timer, idle prompt, tray and error messages. */
export const shell: Translation<typeof es> = {
	appName: 'Nexus',
	/** Reference shown for a task that has no GitHub issue. */
	localReference: 'local',
	sidebar: {
		expand: 'Expand sidebar (Ctrl B)',
		collapse: 'Collapse sidebar (Ctrl B)',
		toggleTip: 'Hide or show the sidebar (Ctrl B)',
		searchTip: 'Search tasks or run commands (Ctrl K)',
		searchAria: 'Search or run (Ctrl K)',
		search: 'Search or run…',
		accountConnected: 'GitHub connected',
		accountDisconnected: 'GitHub not connected'
	},
	nav: {
		today: 'Today',
		todayTip: 'Today (Alt 1)',
		week: 'Week',
		weekTip: 'Plan the week or the sprint (Alt 6)',
		inbox: 'Tasks',
		inboxTip: 'Tasks (Alt 2)',
		github: 'Inbox',
		githubTip: 'GitHub Inbox: what needs you, your PRs and what you follow (Alt 4)',
		githubCountsTip: (urgent: number, unread: number) => `Inbox · ${urgent} urgent · ${unread} unread (Alt 4)`,
		githubUrgentAria: 'Inbox, {count} urgent',
		githubGroupTip: 'Show only “{title}” ({number})',
		unestimated: 'Unestimated',
		unestimatedTip: 'Estimate your unestimated tasks (Alt 5)',
		unestimatedCountTip: '{count} of your tasks unestimated: {count|it doesn’t|they don’t} count towards the day’s capacity (Alt 5)',
		projects: 'Projects',
		kanban: 'Kanban',
		kanbanTip: 'Kanban (Alt 3)',
		projectTip: '{owner} Kanban · {title}',
		savedSearches: 'Saved searches',
		newSearch: 'New saved search',
		newSearchTip: 'New saved search (in Settings)',
		savedSearchTip: 'Saved search “{name}”: {query}',
		savedViews: 'Saved views',
		savedViewTip: 'Saved view “{name}”',
		deleteViewTip: 'Delete this saved view (tasks aren’t touched)',
		deleteViewAria: 'Delete the view {name}',
		viewDeleted: 'View “{name}” deleted',
		settings: 'Settings',
		settingsTip: 'Settings (Ctrl ,)'
	},
	update: {
		notice: 'New version',
		noticeTip: 'Nexus {version} is available: see what’s new and update',
		title: 'Nexus {version} is available',
		noNotes: 'This version has no release notes.',
		how: 'Nexus downloads the installer, checks that it’s the one GitHub published and installs it. The system will ask for your permission. Your data is kept.',
		manual: 'This installation can’t be updated from the app: download the file from the release page.',
		install: 'Download and install',
		installTip: 'Download this version and install it',
		downloading: 'Downloading…',
		installing: 'Installing… If the system asks for your password, enter it to continue.',
		percent: '{percent}%',
		progressLabel: 'Update progress',
		installed: 'The new version is installed. Quit Nexus and open it again: until then the previous one keeps running, even if you close the window.',
		opened: 'The installer is open. When it finishes, quit Nexus and open it again: until then the previous version keeps running, even if you close the window.',
		quit: 'Quit Nexus',
		quitTip: 'Stop the timer if needed, sync and quit completely',
		page: 'View on GitHub',
		pageTip: 'Open this version’s page on GitHub, in the browser',
		close: 'Close',
		closeTip: 'Close (Esc). The notice stays in the sidebar'
	},
	crumb: {
		today: 'Today',
		week: 'Week',
		inbox: 'Tasks',
		projects: 'Projects',
		kanban: 'Kanban',
		github: 'Inbox',
		savedSearches: 'Saved searches',
		settings: 'Settings',
		task: 'Task'
	},
	sync: {
		running: 'Syncing…'
	},
	palette: {
		aria: 'Command Palette',
		tabsAria: 'Result type',
		tabs: {
			all: 'All',
			tasks: 'Tasks',
			actions: 'Actions',
			nav: 'Screens'
		},
		tabTip: 'Show {what} (Tab switches tabs)',
		allResults: 'all results',
		commands: {
			goToday: 'Go to Today',
			goWeek: 'Go to Week',
			goInbox: 'Go to Tasks',
			goKanban: 'Go to Kanban',
			goGitHub: 'Go to GitHub Inbox',
			goEstimate: 'Go to Unestimated',
			goSettings: 'Go to Settings',
			lightTheme: 'Switch to light theme',
			darkTheme: 'Switch to dark theme',
			sync: 'Sync with GitHub',
			resumeTimer: 'Resume timer',
			pauseTimer: 'Pause timer',
			help: 'Keyboard shortcuts',
			create: 'Create task “{title}”'
		},
		actions: {
			open: 'Open in the panel',
			timer: 'Start timer',
			plan: 'Plan for today',
			move: 'Move to column…',
			assign: 'Assign to…',
			github: 'Open on GitHub',
			estimate: 'Estimate…'
		},
		assignHint: {
			remove: 'unassign',
			add: 'assign'
		},
		estimateNone: 'Unestimated',
		estimateTyped: '{minutes} minutes ({duration})',
		modes: {
			move: 'Move to column',
			assign: 'Assign to',
			estimate: 'Estimate'
		},
		sections: {
			openTasks: 'Open tasks',
			tasks: 'Tasks · {count}',
			actionsOn: 'Actions on “{title}”',
			nav: 'Go to',
			commands: 'Commands'
		},
		placeholder: {
			root: 'Search tasks (#42, repo:acme/api, status:"In Progress") or type an action…',
			estimate: 'Minutes, or pick an option…',
			filter: 'Filter…'
		},
		searching: 'Searching…',
		noResults: 'No matches for “{query}”',
		empty: 'Nothing to pick here.',
		tips: {
			title: 'Try',
			goTo: '“Go to…” Today, Tasks, Kanban, Inbox or Settings',
			syntax: '#number to jump to an issue, repo:owner/name or status:"In Progress"'
		},
		preview: {
			estimated: 'Estimate',
			now: 'Now',
			tracking: 'timer running'
		},
		footer: {
			navigate: 'navigate',
			open: 'open',
			apply: 'apply',
			timer: 'start timer',
			plan: 'plan today',
			filter: 'filter by type',
			close: 'close',
			back: 'back'
		}
	},
	shortcutsHelp: {
		title: 'Keyboard shortcuts',
		closeTip: 'Close the help (Esc)',
		note: 'Single keys don’t count while you’re typing in a field.',
		onlyThisTip: 'Show only this screen’s shortcuts',
		allTip: 'Also show the shortcuts of the other screens',
		hideOthers: 'Hide those of other screens',
		showOthers: 'Show those of other screens ({count})'
	},
	shortcuts: {
		global: {
			title: 'On any screen',
			palette: 'Command Palette',
			today: 'Go to Today',
			inbox: 'Go to Tasks',
			kanban: 'Go to Kanban',
			github: 'Go to GitHub Inbox',
			estimate: 'Go to Unestimated',
			week: 'Go to Week',
			settings: 'Settings',
			timer: 'Pause or resume the timer',
			sidebar: 'Hide or show the sidebar',
			undo: 'Undo the last action',
			help: 'This help'
		},
		today: {
			title: 'Today',
			next: 'Next task (also ↓)',
			previous: 'Previous task (also ↑)',
			open: 'Open the detail',
			timer: 'Start the timer on the selected task',
			log: 'Log time (1 +15 min · 2 +30 min · 3 +1 h · T other)',
			day: 'Previous day (→ next)',
			retry: 'Retry the sync if it failed',
			complete: 'Complete or reopen',
			plan: 'Plan or remove from the day',
			estimate: 'Estimate',
			github: 'Open the issue on GitHub',
			capacity: 'Edit the day’s capacity',
			reorder: 'Move up in the plan (Alt+↓ moves down)',
			density: 'Toggle compact / comfortable density'
		},
		week: {
			title: 'Week',
			next: 'Next card (K, previous)',
			move: 'Move the card to the next day (←, the previous one)',
			weekday: 'Plan it for Monday (2 Tuesday… 7 Sunday)',
			remove: 'Remove it from its day',
			open: 'Open the detail',
			timer: 'Start or pause the timer',
			complete: 'Complete or reopen',
			period: 'Next period (←, previous)',
			kinds: 'Show the week (S, the sprint)',
			today: 'Back to today',
			search: 'Search unplanned tasks'
		},
		inbox: {
			title: 'Tasks',
			next: 'Next (K, previous)',
			open: 'Open in the panel',
			github: 'Open the issue on GitHub',
			select: 'Select for batch actions',
			search: 'Search',
			views: 'List (V T table, V R roadmap, V K Kanban)',
			density: 'Toggle compact / comfortable density',
			clearSelection: 'Clear the selection'
		},
		github: {
			title: 'GitHub Inbox',
			next: 'Next (K, previous)',
			open: 'Open the detail',
			github: 'Open on GitHub',
			done: 'Mark as done (Shift+E, its repository; Alt+E, the whole group)',
			snooze: 'Snooze (1 afternoon · 2 tomorrow · 3 next week · 4 pick)',
			mute: 'Mute the thread',
			read: 'Mark as read or unread (Shift+U, its repository; Alt+U, the whole group)',
			plan: 'Plan today (on a PR, the issue it closes)',
			issue: 'Open the issue the PR closes',
			timer: 'Start the timer (if it’s already a task)',
			group: 'Filter by group (2, 3, 4; press again for all)',
			layout: 'Grouped (V L, dense list)',
			search: 'Search',
			reply: 'Refresh the Inbox (with the detail open, reply)',
			close: 'Close the detail'
		},
		estimate: {
			title: 'Unestimated',
			next: 'Next task (K, previous)',
			preset: 'First one-click estimate (2, 3… the next ones)',
			other: 'Type another amount (1h30, 45m)',
			skip: 'Skip the task and move to the next one',
			open: 'Open the detail'
		},
		kanban: {
			title: 'Kanban',
			move: 'Move the focused card to the previous column (Alt → next)',
			open: 'Open the card',
			timer: 'Start the timer on the card',
			plan: 'Plan the card for today',
			columns: 'Next columns, or expand the folded one (Shift ← previous)',
			github: 'Open the issue on GitHub'
		},
		detail: {
			title: 'Task detail',
			next: 'Next task (K, previous)',
			scroll: 'Scroll down the detail (↑, up; Page Down and Page Up, one screen; Home and End)',
			timer: 'Start or pause the timer (also Ctrl+↵)',
			deepWork: 'Deep Work: just this task, with a countdown',
			copy: 'Copy the description as markdown',
			plan: 'Add to today’s plan',
			log: 'Log time by hand',
			complete: 'Complete or reopen',
			github: 'Open the issue on GitHub',
			fullScreen: 'Full screen',
			close: 'Close (in full screen, F or Esc goes back to the panel)'
		},
		settings: {
			title: 'Settings',
			sections: 'Appearance (2 Preferences, 3 Account, 4 Projects, 5 Inbox, 6 Data)'
		},
		palette: {
			title: 'Command Palette',
			open: 'Open the task or pick',
			timer: 'Start the timer on the task',
			plan: 'Plan it for today',
			create: 'Create a task from what you typed',
			filter: 'Filter by type: all, tasks, actions or screens',
			back: 'Go back or close'
		}
	},
	toasts: {
		undo: 'Undo',
		undoTip: 'Undo the action (Ctrl Z)',
		closeTip: 'Close the notice',
		closeAria: 'Close notice'
	},
	undo: {
		moved: 'Moved to {column}',
		unplanned: 'Removed from the plan',
		completed: 'Task completed',
		completedTitle: '“{title}” completed',
		blockDeleted: 'Block deleted',
		completedMany: '{count} {count|task|tasks} completed'
	},
	timer: {
		openTaskTip: 'Open the task being timed',
		pauseAria: 'Pause timer (Ctrl .)',
		pauseTip: 'Pause: closes the current time block (Ctrl .)',
		resumeTip: 'Resume: opens another block on the last timed task (Ctrl .)',
		startTip: 'Start the timer on the open task (Ctrl .)',
		resume: 'Resume',
		start: 'Start this one'
	},
	idle: {
		/** Split around the minutes: “You spent <minutes> away”. */
		titleBefore: 'You spent',
		titleAfter: 'away',
		/** Split around the times: “From <from> to <to>. What were you doing?”. */
		from: 'From',
		to: 'to',
		question: '. What were you doing?',
		keepTip: 'The time counts on the timer’s task (Esc)',
		keep: 'Still on “{title}”',
		keepHint: 'The time stays on the timer',
		breakTip: 'The time doesn’t count: it is taken off the timer',
		break: 'It was a break',
		breakHintRunning: 'It is taken off the timer',
		breakHintStopped: 'It isn’t logged to anything',
		assignTitle: 'Log it to a task',
		searchPlaceholder: 'Search: #number or title',
		searchAria: 'Search tasks',
		taskTip: 'Log the time to this task as a manual block',
		emptyPlan: 'No tasks in today’s plan: search for one.',
		noMatch: 'No open tasks match.'
	},
	tray: {
		pause: 'Pause',
		/** Rust replaces `{title}` with the running task's title, shortened. */
		complete: 'Complete “{title}”',
		stopped: 'No timer running',
		resume: 'Resume last task',
		plan: 'Today’s plan',
		open: 'Open Nexus',
		quit: 'Quit',
		inbox: (n: number) => `Inbox: ${n} urgent`
	},
	age: {
		now: 'now',
		minutes: '{count} min',
		hours: '{count} h',
		days: '{count} d'
	},
	errors: {
		validation: 'Invalid value: {detail}',
		githubAuth: 'GitHub rejected the token. Check that it hasn’t expired and that it has the read:project and repo scopes.',
		githubNotConnected: 'Connect your GitHub account in Settings.',
		githubRateLimit: 'GitHub has limited requests. Try again after {time}.',
		network: 'Can’t connect to GitHub. Check your internet connection.',
		githubForbidden:
			'The token doesn’t have permission to read this on GitHub. A classic token needs read:project and repo; a fine-grained one needs access to the organization and its “Projects” permission.',
		githubUnavailable: 'GitHub couldn’t respond in time (after several attempts). Sync again in a while.',
		githubUnexpected: 'GitHub sent an unexpected response: {detail}',
		projectAlreadyConfigured: 'That Project is already configured. Remove it first if you want to change its mapping.',
		notFound: 'Not found: it may have been deleted, or the token may no longer have access.',
		taskNotLinked: 'It’s a local task: it has no issue on GitHub.',
		browserOpen: 'Couldn’t open the browser: {detail}',
		storage: 'Couldn’t save on this computer: {detail}',
		updateRejected: 'The downloaded installer doesn’t match the one GitHub published, so it wasn’t installed. Try again or download it from the release page.',
		updateFailed: 'Couldn’t install: {detail}'
	}
};
