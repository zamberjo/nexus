import { describe, expect, it } from 'vitest';
import { fieldChips, shortSprint } from '../../../src/ui/project-fields';
import { aTask } from '../../support/fixtures';

const withFields = (fields: { name: string; value: string }[]) => aTask({ details: { labels: [], assignees: [], commentCount: 0, fields } });

describe('Sprint and Domain chips on the card', () => {
	it('the Sprint is shortened to its last number', () => {
		expect([shortSprint('Sprint 24'), shortSprint('Iteration 2026-12 #7'), shortSprint('Q4')]).toEqual(['S24', 'S7', 'S4']);
		expect(shortSprint('Actual')).toBe('Actual');
	});

	it('they are recognised by the field name, in English or Spanish', () => {
		expect(fieldChips(withFields([{ name: 'Sprint', value: 'Sprint 24' }, { name: 'Domains', value: 'Backend' }]))).toEqual({ sprint: 'S24', domain: 'Backend' });
		expect(fieldChips(withFields([{ name: 'Iteración', value: 'Ciclo 3' }, { name: 'Área', value: 'Infra' }]))).toEqual({ sprint: 'S3', domain: 'Infra' });
	});

	it('without those fields there are no chips', () => {
		expect(fieldChips(withFields([{ name: 'Spent', value: '2.5' }]))).toEqual({ sprint: null, domain: null });
	});
});
