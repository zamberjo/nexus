import type { Translation } from '../catalog';
import type { deepWork as es } from '../es/deepWork';

/** Deep Work: the full-window session and its scripts in Settings. */
export const deepWork: Translation<typeof es> = {
	name: 'Deep Work',
	intro: 'Just this task on screen, with no Inbox notifications until time is up. How long?',
	minutes: '{minutes} min',
	startTip: 'Start a {minutes}-minute session and time the task',
	stop: 'End early',
	stopTip: 'End the session now. The timer keeps running',
	finished: 'The {minutes} minutes are up. The timer is still running: do another session, stop it for a break or go back to the app.',
	pause: 'Stop and take a break',
	pauseTip: 'Stop the timer and leave',
	leave: 'Leave',
	leaveTip: 'Go back to the app and leave the timer as it is (Esc)',
	notification: '{minutes}-minute session finished',
	hookFailed: 'The Deep Work script couldn’t run: {error}',
	open: 'Deep Work',
	openTip: 'Work on this task alone, full window and with a countdown (D)',
	settings: {
		title: 'Deep Work scripts',
		help: 'Nexus runs these scripts of yours when a session starts and ends, to mute chat, change your status or call a webhook with curl. Create them in this folder and make them executable:',
		found: 'ready',
		missing: 'missing or not executable',
		variables: 'They receive NEXUS_TASK_TITLE, NEXUS_TASK_REFERENCE and NEXUS_MINUTES as environment variables.'
	}
};
