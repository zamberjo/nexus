import { common } from './common';
import { today } from './today';
import { inbox } from './inbox';
import { kanban } from './kanban';
import { estimate } from './estimate';
import { detail } from './detail';
import { githubInbox } from './githubInbox';
import { settings } from './settings';
import { shell } from './shell';

/** Spanish catalog, one section per screen or shared area. */
export const es = {
	common,
	today,
	inbox,
	kanban,
	estimate,
	detail,
	githubInbox,
	settings,
	shell
} as const;
