import { describe, expect, it } from 'vitest';
import { planAddChoice } from '../../../src/ui/plan-add';
import { aTask, GITHUB_IN_PROJECT } from '../../support/fixtures';

const login = aTask({ id: 'task-login', title: 'Arreglar login', github: GITHUB_IN_PROJECT });
const logs = aTask({ id: 'task-logs', title: 'Revisar logs de login' });
const done = aTask({ id: 'task-done', title: 'Arreglar login viejo', completedAt: 1_795_000_000_000 });
const none = new Set<string>();

const kinds = (choice: ReturnType<typeof planAddChoice>) => choice.options.map((o) => (o.kind === 'task' ? o.task.title.value : `crear «${o.title}»`));

describe('Adding to the plan by issue number or by title', () => {
	it('#number picks that issue\'s task and never offers to create a task with that name', () => {
		const choice = planAddChoice('#42', [login], none);
		expect(kinds(choice)).toEqual(['Arreglar login']);
		expect(choice.selected).toBe(0);
	});

	it('an issue that is not imported creates nothing and warns', () => {
		const choice = planAddChoice('acme/api#999', [], none);
		expect(choice.options).toEqual([]);
		expect(choice.message).toContain('No hay ninguna tarea abierta con la issue acme/api#999');
	});

	it('an issue already in the plan warns about it', () => {
		expect(planAddChoice('#42', [login], new Set(['task-login'])).message).toBe('#42 ya está en el plan');
	});

	it('an identical title (ignoring case) picks the existing task', () => {
		const choice = planAddChoice('arreglar LOGIN', [logs, login], none);
		expect(kinds(choice)).toEqual(['Revisar logs de login', 'Arreglar login', 'crear «arreglar LOGIN»']);
		expect(choice.selected).toBe(1);
	});

	it('with only partial matches, Enter creates a local task; the others are picked by hand', () => {
		const choice = planAddChoice('login', [logs, login], none);
		expect(choice.selected).toBe(2);
		expect(choice.options[2]).toEqual({ kind: 'create', title: 'login' });
	});

	it('does not offer completed tasks or those already in the plan', () => {
		const choice = planAddChoice('Arreglar login', [login, done], new Set(['task-login']));
		expect(kinds(choice)).toEqual(['crear «Arreglar login»']);
	});

	it('with no text there are no options', () => {
		expect(planAddChoice('  ', [login], none)).toEqual({ options: [], selected: -1, message: null });
	});
});
