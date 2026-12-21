import type { FakeProject } from './fake-github';

/** Organization Project with the three fields Nexus maps and some it ignores. */
export const sprintBoard: FakeProject = {
	id: 'PVT_sprint',
	number: 7,
	title: 'Sprint board',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'PVTF_title', name: 'Title', dataType: 'TEXT' },
		{
			id: 'PVTSSF_status',
			name: 'Status',
			dataType: 'SINGLE_SELECT',
			options: [
				{ id: 'opt_todo', name: 'Todo' },
				{ id: 'opt_doing', name: 'In Progress' },
				{ id: 'opt_done', name: 'Done' }
			]
		},
		{ id: 'PVTSSF_priority', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'opt_p1', name: 'P1' }] },
		{ id: 'PVTF_estimate', name: 'Estimate', dataType: 'NUMBER' },
		{ id: 'PVTF_spent', name: 'Time Spent', dataType: 'NUMBER' },
		{ id: 'PVTIF_sprint', name: 'Sprint', dataType: 'ITERATION' }
	]
};

/** Personal Project without number fields. */
export const personalBoard: FakeProject = {
	id: 'PVT_personal',
	number: 1,
	title: 'Personal',
	owner: { login: 'octo-nexus', type: 'User' },
	fields: [
		{
			id: 'PVTSSF_personal_status',
			name: 'Status',
			dataType: 'SINGLE_SELECT',
			options: [{ id: 'opt_p_todo', name: 'Todo' }, { id: 'opt_p_done', name: 'Done' }]
		}
	]
};

/** Closed Project: not offered for adding. */
export const archivedBoard: FakeProject = {
	id: 'PVT_archived',
	number: 2,
	title: 'Old roadmap',
	owner: { login: 'acme', type: 'Organization' },
	closed: true,
	fields: []
};
