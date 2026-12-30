import type { Translation } from '../catalog';
import type { about as es } from '../es/about';

/** “About” dialog. */
export const about: Translation<typeof es> = {
	title: 'About Nexus',
	tagline: 'Daily planner and time tracker for your work on GitHub.',
	open: 'About Nexus',
	openTip: 'Installed version, what’s new and details for reporting a problem',
	close: 'Close',
	closeTip: 'Close (Esc)',
	version: 'Version {version}',
	development: 'development',
	commitTip: 'View commit {commit}, which this was built from, on GitHub',
	news: 'What’s in it',
	newsDate: 'released {date}',
	noNews: 'The changelog has no entry for this version.',
	previous: 'Previous versions',
	previousTip: 'Also show what previous versions brought',
	kind: {
		feat: 'New',
		fix: 'Fixes',
		perf: 'Performance',
		refactor: 'Internal changes',
		other: 'Other'
	},
	dependencies: (n: number) => (n === 1 ? '1 dependency updated' : `${n} dependencies updated`),
	author: 'Created by',
	authorTip: 'Open {url} in the browser',
	license: 'Free software under the {license} license, with no warranty',
	licenseTip: 'Read the license on GitHub: you can use it, change it and share it, with its source open',
	details: {
		title: 'Technical details',
		system: 'System',
		package: 'Package',
		commit: 'Commit',
		webview: 'WebView',
		tauri: 'Tauri',
		sqlite: 'SQLite',
		dataFolder: 'Your data'
	},
	copy: 'Copy details',
	copyTip: 'Copy the version and technical details to paste into a report',
	copied: 'Details copied',
	copyFailed: 'Couldn’t copy to the clipboard',
	repository: 'Source code',
	repositoryTip: 'Open the repository on GitHub',
	report: 'Report a problem',
	reportTip: 'Open a new issue on GitHub with the version and system already filled in',
	check: 'Check for updates',
	checkTip: 'Ask GitHub whether there is a new version',
	checking: 'Checking…',
	upToDate: 'You have the latest version.',
	checkFailed: 'Couldn’t check: {error}',
	available: 'See version {version}',
	availableTip: 'See what the new version brings and install it'
};
