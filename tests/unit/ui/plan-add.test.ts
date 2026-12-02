import { describe, expect, it } from 'vitest';
import { planAddChoice } from '../../../src/ui/plan-add';
import { aTask, GITHUB_IN_PROJECT } from '../../support/fixtures';

const login = aTask({ id: 'task-login', title: 'Arreglar login', github: GITHUB_IN_PROJECT });
const logs = aTask({ id: 'task-logs', title: 'Revisar logs de login' });
const done = aTask({ id: 'task-done', title: 'Arreglar login viejo', completedAt: 1_795_000_000_000 });
const none = new Set<string>();

const kinds = (choice: ReturnType<typeof planAddChoice>) => choice.options.map((o) => (o.kind === 'task' ? o.task.title.value : `crear «${o.title}»`));

describe('Añadir al plan por número de issue o por título', () => {
	it('#número elige la tarea de esa issue y nunca ofrece crear una tarea llamada así', () => {
		const choice = planAddChoice('#42', [login], none);
		expect(kinds(choice)).toEqual(['Arreglar login']);
		expect(choice.selected).toBe(0);
	});

	it('una issue que no está importada no crea nada: avisa', () => {
		const choice = planAddChoice('acme/api#999', [], none);
		expect(choice.options).toEqual([]);
		expect(choice.message).toContain('No hay ninguna tarea abierta con la issue acme/api#999');
	});

	it('una issue que ya está en el plan avisa de eso', () => {
		expect(planAddChoice('#42', [login], new Set(['task-login'])).message).toBe('#42 ya está en el plan');
	});

	it('un título idéntico (sin distinguir mayúsculas) elige la tarea existente', () => {
		const choice = planAddChoice('arreglar LOGIN', [logs, login], none);
		expect(kinds(choice)).toEqual(['Revisar logs de login', 'Arreglar login', 'crear «arreglar LOGIN»']);
		expect(choice.selected).toBe(1);
	});

	it('si solo hay coincidencias parciales, Enter crea una tarea local; las otras se eligen a mano', () => {
		const choice = planAddChoice('login', [logs, login], none);
		expect(choice.selected).toBe(2);
		expect(choice.options[2]).toEqual({ kind: 'create', title: 'login' });
	});

	it('no ofrece tareas completadas ni las que ya están en el plan', () => {
		const choice = planAddChoice('Arreglar login', [login, done], new Set(['task-login']));
		expect(kinds(choice)).toEqual(['crear «Arreglar login»']);
	});

	it('sin texto no hay opciones', () => {
		expect(planAddChoice('  ', [login], none)).toEqual({ options: [], selected: -1, message: null });
	});
});
