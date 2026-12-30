import type { Translation } from '../catalog';
import type { settings as es } from '../es/settings';

/** Settings screens: the six subpages under /settings/<section>. */
export const settings: Translation<typeof es> = {
	title: 'Settings',
	saved: 'Saved',
	sections: {
		appearance: { title: 'Appearance', subtitle: 'Language, theme and list density.' },
		preferences: { title: 'Preferences', subtitle: 'Estimates, timer and inactivity.' },
		account: { title: 'GitHub account', subtitle: 'The account Nexus reads your Projects with.' },
		projects: { title: 'Projects', subtitle: 'The GitHub Projects Nexus follows.' },
		inbox: { title: 'GitHub Inbox', subtitle: 'The repos you follow and your saved searches.' },
		data: { title: 'Data', subtitle: 'Everything lives on your computer (local-first).' }
	},
	nav: {
		label: 'Settings sections',
		sectionTip: '{title}: {subtitle} ({key})',
		shortcuts: 'Keyboard shortcuts',
		shortcutsTip: 'Show all keyboard shortcuts (?)'
	},
	unknownSection: 'That Settings section doesn’t exist.',
	needsAccount: {
		title: 'No GitHub account',
		text: 'Connect your GitHub account to {what}. Meanwhile, you can use local tasks.',
		connect: 'Connect GitHub',
		connectTip: 'Go to “GitHub account” to paste a token (3)',
		forProjects: 'choose the Projects whose tasks you want to see in Nexus',
		forInbox: 'see your Inbox, follow repos and save searches'
	},
	language: {
		title: 'Language',
		help: 'The window reloads when you change it. The timer keeps running.',
		system: 'System ({language})'
	},
	theme: {
		title: 'Theme',
		help: '“System” follows the operating system’s light or dark theme.',
		system: { label: 'System', hint: 'Changes with the desktop', tip: 'Follow the system’s light or dark theme' },
		light: { label: 'Light', hint: 'Warm background, dark text', tip: 'Always use the light theme' },
		dark: { label: 'Dark', hint: 'Less glare at night', tip: 'Always use the dark theme' }
	},
	density: {
		title: 'List density',
		help: 'Applies to Today, Tasks and the Inbox. You can also change it from each view.',
		compact: {
			name: 'Compact',
			text: 'One line per task. More fits on screen: ideal for reviewing and reordering.',
			data: '44 px rows · ~17 visible tasks'
		},
		comfortable: {
			name: 'Comfortable',
			text: 'Two lines with repo, labels, PR and checks. Estimate and time stand out more.',
			data: '64 px rows · ~12 visible tasks'
		},
		cardTip: 'Use {density} density in all lists',
		perView: 'Remember density per view',
		perViewHelp: 'Today, Tasks and Inbox can each have their own.',
		perViewOffTip: 'Stop remembering each list’s density: they will all use the one chosen above',
		perViewOnTip: 'Let each list remember its density when you change it there',
		reset: 'Reset',
		resetTip: 'Forget each list’s density and use the one chosen above everywhere',
		shortcut: 'Shortcut to toggle it in any list'
	},
	preferences: {
		estimate: {
			title: 'Estimates',
			helpBefore: 'The one-click estimates offered on tasks and in the palette. Separate them with commas: ',
			helpExample: '1h, 2h, 4h',
			helpOr: ' or ',
			helpExample2: '90m',
			helpAfter: '.',
			presetsLabel: 'One-click estimates',
			invalid: (wrong: readonly string[]) => `Can’t understand “${wrong.join('”, “')}”. Use hours or minutes: 1h, 90m, 1h30.`
		},
		timer: {
			title: 'Timer',
			stopOnClose: 'Stop the timer when quitting Nexus',
			stopOnCloseHelp:
				'With the icon in the system tray, closing the window only hides it: to quit, use “Quit” in its menu. If you turn this off, time keeps counting with the app closed until you stop it.',
			idle: 'When I come back after a while without mouse or keyboard, ask what I was doing',
			idleFrom: 'after',
			idleMinutes: 'minutes',
			idleMinutesLabel: 'Minutes of inactivity',
			idleHelp: 'You can keep it on the timer, take it off as a break or log it to another task.',
			idleUnavailable: 'This desktop doesn’t report inactivity (it is read from GNOME or the freedesktop ScreenSaver), so Nexus won’t ask.'
		}
	},
	scope: {
		title: 'What to bring from GitHub',
		help: 'Issues, PRs and notifications of these organizations, people or repositories, and nothing else. It is kept on this computer only: another one can have a different choice.',
		everything: 'Everything your token can see.',
		placeholder: 'organization or owner/repo',
		label: 'Organization, person or repository',
		add: 'Add',
		addTip: 'Add it to the list; nothing changes until you save',
		suggestionTip: 'Add {owner} to the list',
		remove: 'Remove {entry}',
		invalid: '“{entry}” doesn’t look like an organization, a person or a repository (owner/repo).',
		consequence: 'Tasks left out disappear from Nexus with their logged time kept, and come back if you include them again. Your saved searches aren’t limited.',
		save: 'Save',
		saveTip: 'Apply it and sync again',
		outside: 'outside what you bring',
		outsideTip: 'Nothing arrives from this repo: it isn’t in “What to bring from GitHub” (GitHub account)'
	},
	account: {
		connection: 'Connection',
		connectedAs: 'Connected as ',
		tokenStored: 'With a personal token stored in the system keychain.',
		disconnect: 'Disconnect',
		disconnectTip: 'Disconnect the account: deletes the token from the keychain. Imported tasks stay',
		manageProjects: 'Manage Projects',
		manageProjectsTip: 'Choose the GitHub Projects Nexus follows (4)',
		pasteToken: 'Paste a GitHub personal token. It is stored in the system keychain, never in the Nexus database.',
		tokenPlaceholder: 'ghp_…',
		connect: 'Connect',
		connecting: 'Connecting…',
		connectTip: 'Check the token with GitHub and store it in the system keychain'
	},
	projects: {
		title: 'Followed Projects',
		help: 'Nexus syncs their issues and sends logged time to the field you choose.',
		add: 'Add Project',
		addTip: 'Choose a GitHub Project to import its issues as tasks: choose, map fields and filter',
		emptyTitle: 'No Projects',
		emptyText: 'You don’t follow any Projects v2 yet. Add one and its issues will arrive as tasks; meanwhile, you can use local tasks.',
		meta: 'Projects v2 · {count} {count|column|columns}',
		sync: 'Sync',
		syncTip: 'Download the Project’s issues now and send the columns, estimates and time changed in Nexus',
		remove: 'Remove',
		removeTip: 'Stop following this Project in Nexus; nothing changes on GitHub',
		columns: 'Columns: ',
		timeField: 'Logged time: {value}',
		timeNotSynced: 'not synced',
		timeSyncedIn: 'synced in {unit}',
		hours: 'hours',
		minutes: 'minutes',
		neverSynced: 'Never synced',
		lastSynced: 'Last synced: {when}',
		syncResult: (r: { created: number; updated: number; removed: number; skipped: number; pushed: number }) =>
			`${r.created} new · ${r.updated} updated · ${r.removed} removed · ${r.skipped} filtered out${r.pushed === 0 ? '' : ` · time sent for ${r.pushed}`}`,
		filterAssignedToMe: 'issues assigned to me',
		filterAnyone: 'everyone’s issues',
		filterSummary: 'Imports {who}',
		filterSummaryExcept: 'Imports {who}, except those in {columns}',
		saveFilter: 'Save filter',
		saveFilterTip: 'Save which issues are imported from this Project',
		cancelFilterTip: 'Discard the changes to the filter',
		editFilter: 'change',
		editFilterTip: 'Change which issues are imported: only those assigned to you, and which columns are excluded',
		form: {
			threeSteps: 'Three steps: choose, map fields and filter.',
			stepsLabel: 'Steps',
			steps: { choose: 'Choose Project', map: 'Map fields', filter: 'Filter' },
			chooseLegend: '1 · Choose a Project',
			project: 'Project',
			choosePlaceholder: 'Choose a Project…',
			byUrl: 'Not in the list? Paste its URL',
			urlPlaceholder: 'https://github.com/orgs/…/projects/14',
			find: 'Find',
			findTip: 'Find the Project by its GitHub URL',
			inaccessibleBefore: 'The token can’t read the Projects of {owners}. A classic token needs the scope ',
			inaccessibleMiddle: ' (and ',
			inaccessibleAfter: ' to write); a fine-grained one needs the “Projects” organization permission in each organization.',
			mapLegend: '2 · Map the fields',
			statusField: 'Kanban columns (single-select field)',
			fieldWithOptions: '{name} ({count} {count|option|options})',
			estimateField: 'Estimate (number field)',
			timeSpentField: 'Logged time (number field)',
			doNotSync: 'Don’t sync',
			unit: 'Unit (estimate and time)',
			filterLegend: '3 · Which tasks to import',
			cancelTip: 'Don’t add the Project (Esc)',
			saveTip: 'Start following the Project with this field mapping and filter'
		}
	},
	importFilter: {
		legend: 'Which issues are imported as tasks',
		onlyMine: 'Only those assigned to me',
		exclude: 'Don’t import those in:'
	},
	workflow: {
		title: 'Workflow',
		onStart: 'When the timer starts, move to',
		onComplete: 'When completed, move to',
		onReopen: 'When reopened, move back to',
		doNotMove: 'Don’t move',
		priorityFrom: 'Take issue priority from',
		noPriorityField: 'None (priority only in Nexus)',
		currentField: 'current field',
		priorityOptionTip: '{name}: {level} (from its order on GitHub)',
		levels: { urgent: 'top priority', high: 'high', medium: 'medium', low: 'low' },
		rounding: 'Time on GitHub: round to',
		minDelta: 'and smallest change to send',
		minutes: '{count} min',
		alwaysPush: 'any (always send)',
		help: 'Planning a task doesn’t move it. Column changes and time are sent when you pause, complete or close the app (never while the timer is running), and on every sync if anything was left to send.'
	},
	rules: {
		title: 'Rules for proposing the plan',
		help: 'Which tasks are included when you press “Propose plan”, and in what order. Overdue tasks and those carried over from another day always go first; within a column, priority decides.',
		noColumns: 'Add a Project to order its columns.',
		first: 'First',
		firstTip: 'Propose these before the rest, in list order',
		normal: 'Normal',
		normalTip: 'Propose them after the first ones',
		never: 'Never',
		neverTip: 'Don’t propose tasks from this column',
		up: 'Move “{column}” up',
		ruleOf: 'Rule for the {column} column',
		unestimated: 'Also propose unestimated tasks',
		fallback: 'counting them as',
		fallbackLabel: 'Duration assumed for an unestimated task',
		fallbackInvalid: 'Enter a duration, such as 30m, 1h or 1h30.'
	},
	blocks: {
		title: 'Fixed blocks',
		help: 'Time that is already taken every week (the daily, lunch). It is taken off the day’s capacity, and plan proposals allow for it.',
		titlePlaceholder: 'Daily, lunch…',
		titleLabel: 'Block name',
		days: 'Days of the week',
		from: 'From',
		to: 'To',
		add: 'Add',
		addTip: 'Reserve this time every week',
		remove: 'Remove “{title}”',
		timeInvalid: 'Enter the start and end times (9:30, 1330). The end must be later than the start.',
		daysMissing: 'Choose at least one day of the week.',
		everyDay: 'every day',
		workingDays: 'Monday to Friday'
	},
	inbox: {
		show: {
			title: 'What is shown',
			hideOthersDrafts: 'Hide other people’s drafts',
			hideOthersDraftsHelp: 'Draft PRs that aren’t yours don’t show up or count in the Inbox until they are marked as ready for review. Yours are always shown.',
			notifyUrgent: 'Show desktop notifications for urgent items',
			notifyUrgentHelp: 'When someone mentions you or requests your review. Only for new items, and not while you’re looking at the Inbox.',
			notifyDescriptions: 'Show a desktop notification when a task’s description changes',
			notifyDescriptionsHelp: 'When someone else edits the issue. The task stays marked in the lists until you open it.'
		},
		levels: {
			silent: { label: 'Silent', tip: 'Only if you’re mentioned or your review is requested' },
			releases: { label: 'Releases', tip: 'Also published releases' },
			prs: { label: 'PRs and releases', tip: 'Also new and merged PRs' },
			all: { label: 'All', tip: 'Also new issues' }
		},
		follows: {
			title: 'Repositories you follow',
			help: 'Choose repos and how much noise you want from each in the GitHub Inbox.',
			levelLabel: 'Noise from {repo}',
			levelTip: '{label}: {tip}',
			unfollow: 'Unfollow {repo}',
			empty: 'You don’t follow any repos. What concerns you (mentions, reviews, your PRs) arrives anyway.',
			repoPlaceholder: 'owner/repo',
			repoLabel: 'Repo to follow',
			follow: 'Follow',
			followTip: 'Follow the repo with “PRs and releases”',
			alwaysArrive: 'Your mentions and reviews always arrive, whatever the level.'
		},
		searches: {
			title: 'Saved searches',
			help: 'Paste a GitHub filter and save it as your own named view; it appears in the sidebar.',
			edit: 'Edit search {name}',
			remove: 'Remove search {name}',
			new: 'New search',
			editing: 'Edit search',
			queryPlaceholder: 'is:pr is:open review-requested:@me org:acme',
			queryLabel: 'GitHub query',
			namePlaceholder: 'Name',
			nameLabel: 'Search name',
			checking: 'Checking on GitHub…',
			validBefore: 'Valid filter · ',
			validAfter: ' {count|result|results} now',
			cancelTip: 'Stop editing',
			save: 'Save search',
			saveTip: 'Save the search with that name'
		}
	},
	reset: {
		title: 'Delete all data',
		text: 'Deletes tasks, logged time, plans, configured Projects, saved views and preferences from this computer, and removes the GitHub token from the keychain. What is already on GitHub isn’t touched. This can’t be undone.',
		open: 'Delete all data…',
		openTip: 'Asks for confirmation before deleting all data from this computer',
		word: 'DELETE',
		confirmBefore: 'Type ',
		confirmAfter: ' to confirm:',
		confirm: 'Delete everything',
		confirming: 'Deleting…',
		confirmTip: 'Delete everything and restart the app; this can’t be undone',
		cancelTip: 'Don’t delete anything'
	}
};
