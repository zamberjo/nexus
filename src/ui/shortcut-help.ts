import { t } from './i18n';

/** Keyboard shortcuts for the `?` help, per screen. Keys are those of `Kbd`. */
export type HelpScreen = 'global' | 'today' | 'week' | 'inbox' | 'github' | 'estimate' | 'kanban' | 'detail' | 'settings' | 'palette';
export interface ShortcutGroup {
	readonly title: string;
	/** Screen it belongs to: the help highlights the active screen's. `global`: always shown. */
	readonly screen: HelpScreen;
	readonly items: readonly { readonly keys: readonly string[]; readonly label: string }[];
}

export const SHORTCUT_HELP: readonly ShortcutGroup[] = [
	{
		title: t('shell.shortcuts.global.title'),
		screen: 'global',
		items: [
			{ keys: ['Ctrl', 'K'], label: t('shell.shortcuts.global.palette') },
			{ keys: ['Alt', '1'], label: t('shell.shortcuts.global.today') },
			{ keys: ['Alt', '2'], label: t('shell.shortcuts.global.inbox') },
			{ keys: ['Alt', '3'], label: t('shell.shortcuts.global.kanban') },
			{ keys: ['Alt', '4'], label: t('shell.shortcuts.global.github') },
			{ keys: ['Alt', '5'], label: t('shell.shortcuts.global.estimate') },
			{ keys: ['Alt', '6'], label: t('shell.shortcuts.global.week') },
			{ keys: ['Ctrl', ','], label: t('shell.shortcuts.global.settings') },
			{ keys: ['Ctrl', '.'], label: t('shell.shortcuts.global.timer') },
			{ keys: ['Ctrl', 'B'], label: t('shell.shortcuts.global.sidebar') },
			{ keys: ['Ctrl', 'Z'], label: t('shell.shortcuts.global.undo') },
			{ keys: ['?'], label: t('shell.shortcuts.global.help') }
		]
	},
	{
		title: t('shell.shortcuts.today.title'),
		screen: 'today',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.today.next') },
			{ keys: ['K'], label: t('shell.shortcuts.today.previous') },
			{ keys: ['↵'], label: t('shell.shortcuts.today.open') },
			{ keys: ['Ctrl', '↵'], label: t('shell.shortcuts.today.timer') },
			{ keys: ['I'], label: t('shell.shortcuts.today.log') },
			{ keys: ['←'], label: t('shell.shortcuts.today.day') },
			{ keys: ['R'], label: t('shell.shortcuts.today.retry') },
			{ keys: ['X'], label: t('shell.shortcuts.today.complete') },
			{ keys: ['P'], label: t('shell.shortcuts.today.plan') },
			{ keys: ['E'], label: t('shell.shortcuts.today.estimate') },
			{ keys: ['O'], label: t('shell.shortcuts.today.github') },
			{ keys: ['C'], label: t('shell.shortcuts.today.capacity') },
			{ keys: ['Alt', '↑'], label: t('shell.shortcuts.today.reorder') },
			{ keys: ['V', 'D'], label: t('shell.shortcuts.today.density') }
		]
	},
	{
		title: t('shell.shortcuts.week.title'),
		screen: 'week',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.week.next') },
			{ keys: ['Alt', '→'], label: t('shell.shortcuts.week.move') },
			{ keys: ['1'], label: t('shell.shortcuts.week.weekday') },
			{ keys: ['P'], label: t('shell.shortcuts.week.remove') },
			{ keys: ['↵'], label: t('shell.shortcuts.week.open') },
			{ keys: ['Ctrl', '↵'], label: t('shell.shortcuts.week.timer') },
			{ keys: ['X'], label: t('shell.shortcuts.week.complete') },
			{ keys: ['→'], label: t('shell.shortcuts.week.period') },
			{ keys: ['W'], label: t('shell.shortcuts.week.kinds') },
			{ keys: ['H'], label: t('shell.shortcuts.week.today') },
			{ keys: ['/'], label: t('shell.shortcuts.week.search') }
		]
	},
	{
		title: t('shell.shortcuts.inbox.title'),
		screen: 'inbox',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.inbox.next') },
			{ keys: ['↵'], label: t('shell.shortcuts.inbox.open') },
			{ keys: ['O'], label: t('shell.shortcuts.inbox.github') },
			{ keys: [t('common.spaceKey')], label: t('shell.shortcuts.inbox.select') },
			{ keys: ['/'], label: t('shell.shortcuts.inbox.search') },
			{ keys: ['V', 'L'], label: t('shell.shortcuts.inbox.views') },
			{ keys: ['V', 'D'], label: t('shell.shortcuts.inbox.density') },
			{ keys: ['Esc'], label: t('shell.shortcuts.inbox.clearSelection') }
		]
	},
	{
		title: t('shell.shortcuts.github.title'),
		screen: 'github',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.github.next') },
			{ keys: ['↵'], label: t('shell.shortcuts.github.open') },
			{ keys: ['O'], label: t('shell.shortcuts.github.github') },
			{ keys: ['E'], label: t('shell.shortcuts.github.done') },
			{ keys: ['S'], label: t('shell.shortcuts.github.snooze') },
			{ keys: ['M'], label: t('shell.shortcuts.github.mute') },
			{ keys: ['U'], label: t('shell.shortcuts.github.read') },
			{ keys: ['P'], label: t('shell.shortcuts.github.plan') },
			{ keys: ['I'], label: t('shell.shortcuts.github.issue') },
			{ keys: ['Ctrl', '↵'], label: t('shell.shortcuts.github.timer') },
			{ keys: ['1'], label: t('shell.shortcuts.github.group') },
			{ keys: ['V', 'G'], label: t('shell.shortcuts.github.layout') },
			{ keys: ['/'], label: t('shell.shortcuts.github.search') },
			{ keys: ['R'], label: t('shell.shortcuts.github.reply') },
			{ keys: ['Esc'], label: t('shell.shortcuts.github.close') }
		]
	},
	{
		title: t('shell.shortcuts.estimate.title'),
		screen: 'estimate',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.estimate.next') },
			{ keys: ['1'], label: t('shell.shortcuts.estimate.preset') },
			{ keys: ['E'], label: t('shell.shortcuts.estimate.other') },
			{ keys: ['S'], label: t('shell.shortcuts.estimate.skip') },
			{ keys: ['↵'], label: t('shell.shortcuts.estimate.open') }
		]
	},
	{
		title: t('shell.shortcuts.kanban.title'),
		screen: 'kanban',
		items: [
			{ keys: ['Alt', '←'], label: t('shell.shortcuts.kanban.move') },
			{ keys: ['↵'], label: t('shell.shortcuts.kanban.open') },
			{ keys: ['Ctrl', '↵'], label: t('shell.shortcuts.kanban.timer') },
			{ keys: ['P'], label: t('shell.shortcuts.kanban.plan') },
			{ keys: ['Shift', '→'], label: t('shell.shortcuts.kanban.columns') },
			{ keys: ['O'], label: t('shell.shortcuts.kanban.github') }
		]
	},
	{
		title: t('shell.shortcuts.detail.title'),
		screen: 'detail',
		items: [
			{ keys: ['J'], label: t('shell.shortcuts.detail.next') },
			{ keys: ['↓'], label: t('shell.shortcuts.detail.scroll') },
			{ keys: ['T'], label: t('shell.shortcuts.detail.timer') },
			{ keys: ['D'], label: t('shell.shortcuts.detail.deepWork') },
			{ keys: ['P'], label: t('shell.shortcuts.detail.plan') },
			{ keys: ['I'], label: t('shell.shortcuts.detail.log') },
			{ keys: ['X'], label: t('shell.shortcuts.detail.complete') },
			{ keys: ['C'], label: t('shell.shortcuts.detail.copy') },
			{ keys: ['O'], label: t('shell.shortcuts.detail.github') },
			{ keys: ['F'], label: t('shell.shortcuts.detail.fullScreen') },
			{ keys: ['Esc'], label: t('shell.shortcuts.detail.close') }
		]
	},
	{
		title: t('shell.shortcuts.settings.title'),
		screen: 'settings',
		items: [
			{ keys: ['1'], label: t('shell.shortcuts.settings.sections') }
		]
	},
	{
		title: t('shell.shortcuts.palette.title'),
		screen: 'palette',
		items: [
			{ keys: ['↵'], label: t('shell.shortcuts.palette.open') },
			{ keys: ['Ctrl', '↵'], label: t('shell.shortcuts.palette.timer') },
			{ keys: ['Alt', '↵'], label: t('shell.shortcuts.palette.plan') },
			{ keys: ['Shift', '↵'], label: t('shell.shortcuts.palette.create') },
			{ keys: ['Tab'], label: t('shell.shortcuts.palette.filter') },
			{ keys: ['Esc'], label: t('shell.shortcuts.palette.back') }
		]
	}
];

/** Active screen from the route; with the detail open (drawer or full screen) the detail wins. */
export function activeScreen(path: string, drawerOpen: boolean): HelpScreen | null {
	if (drawerOpen || path.startsWith('/tasks/')) return 'detail';
	if (path === '/' || path === '') return 'today';
	if (path.startsWith('/week')) return 'week';
	if (path.startsWith('/inbox')) return 'inbox';
	if (path.startsWith('/github')) return 'github';
	if (path.startsWith('/estimate')) return 'estimate';
	if (path.startsWith('/kanban')) return 'kanban';
	if (path.startsWith('/settings')) return 'settings';
	return null;
}

/**
 * What the help shows: the global shortcuts and the active screen's (if the
 * detail is open over a list, that list's too); the rest only on request.
 */
export function helpFor(path: string, drawerOpen: boolean): { readonly active: readonly ShortcutGroup[]; readonly others: readonly ShortcutGroup[] } {
	const screen = activeScreen(path, drawerOpen);
	const below = drawerOpen ? activeScreen(path, false) : null;
	const shown = (g: ShortcutGroup) => g.screen === 'global' || g.screen === screen || g.screen === below;
	return { active: SHORTCUT_HELP.filter(shown), others: SHORTCUT_HELP.filter((g) => !shown(g)) };
}
