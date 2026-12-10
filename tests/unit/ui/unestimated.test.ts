import { describe, expect, it } from 'vitest';
import { unestimatedTasks } from '../../../src/ui/unestimated';
import { aTask, GITHUB_IN_PROJECT } from '../../support/fixtures';

const details = (assignees: string[]) => ({ labels: [], assignees, commentCount: 0, fields: [] });

const mine = aTask({ id: 'mine', github: GITHUB_IN_PROJECT, details: details(['Octo-Nexus']) });
const theirs = aTask({ id: 'theirs', github: { ...GITHUB_IN_PROJECT, issueNumber: 43, issueNodeId: 'I_43', projectItemId: 'PVTI_43' }, details: details(['marta-r']) });
const local = aTask({ id: 'local' });
const estimated = aTask({ id: 'estimated', estimateMinutes: 60 });
const done = aTask({ id: 'done', completedAt: 1_795_000_000_000 });

describe('Tareas sin estimar que te tocan', () => {
	it('las tuyas de GitHub (sin distinguir mayúsculas) y las locales, abiertas y sin estimar', () => {
		expect(unestimatedTasks([mine, theirs, local, estimated, done], 'octo-nexus').map((t) => t.id.value)).toEqual(['mine', 'local']);
	});

	it('sin cuenta conectada, solo las locales y las que no tienen a nadie asignado', () => {
		expect(unestimatedTasks([mine, local], null).map((t) => t.id.value)).toEqual(['local']);
	});
});
