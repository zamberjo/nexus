import type { Translation } from '../catalog';
import type { es } from '../es';
import { about } from './about';
import { common } from './common';
import { today } from './today';
import { inbox } from './inbox';
import { kanban } from './kanban';
import { estimate } from './estimate';
import { detail } from './detail';
import { githubInbox } from './githubInbox';
import { settings } from './settings';
import { shell } from './shell';
import { deepWork } from './deepWork';
import { labels } from './labels';
import { week } from './week';

/** European Portuguese catalog, one section per screen or shared area. */
export const pt: Translation<typeof es> = {
	common,
	labels,
	today,
	week,
	inbox,
	kanban,
	estimate,
	detail,
	deepWork,
	githubInbox,
	settings,
	about,
	shell
};
