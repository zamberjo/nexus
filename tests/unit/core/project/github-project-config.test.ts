import { describe, expect, it } from 'vitest';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import { GitHubProjectConfig, type ConfigureProjectInput } from '#core/domain/project/github-project-config';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import { TimeSyncPolicy } from '#core/domain/timetracking/time-sync-policy';
import { at, unwrap, unwrapErr } from '../../../support/fixtures';

const T0 = at('2026-11-03T09:00:00Z');
const column = (id: string, name: string) => unwrap(KanbanColumn.of(id, name));

const input = (overrides: Partial<ConfigureProjectInput> = {}): ConfigureProjectInput => ({
	id: unwrap(ProjectConfigId.of('cfg-1')),
	project: { nodeId: 'PVT_1', ownerLogin: 'acme', ownerType: 'organization', number: 7, title: 'Sprint board' },
	fieldMapping: { statusFieldId: 'F_status', estimateFieldId: 'F_estimate', timeSpentFieldId: 'F_spent' },
	columns: [column('opt_todo', 'Todo'), column('opt_done', 'Done')],
	timeFieldUnit: 'hours',
	at: T0,
	...overrides
});

describe('Configurar un Project v2', () => {
	it('guarda el mapeo y las columnas, con la política de tiempo por defecto en la unidad elegida', () => {
		const config = unwrap(GitHubProjectConfig.configure(input({ timeFieldUnit: 'minutes' })));
		expect(config.columns.map((c) => c.name)).toEqual(['Todo', 'Done']);
		expect(config.timeSync).toEqual({ ...TimeSyncPolicy.DEFAULT_CONFIG, fieldUnit: 'minutes' });
		expect(config.lastPulledAt).toBeNull();
		expect(config.domainEvents).toEqual([
			expect.objectContaining({
				type: 'GitHubProjectConfigured',
				aggregateId: 'cfg-1',
				payload: expect.objectContaining({ projectNodeId: 'PVT_1', columnOptionIds: ['opt_todo', 'opt_done'], timeFieldUnit: 'minutes' })
			})
		]);
	});

	it('estimación y tiempo imputado son opcionales', () => {
		const config = unwrap(
			GitHubProjectConfig.configure(input({ fieldMapping: { statusFieldId: 'F_status', estimateFieldId: null, timeSpentFieldId: null } }))
		);
		expect(config.fieldMapping.timeSpentFieldId).toBeNull();
	});

	it.each([
		['sin columnas', { columns: [] }, 'columns'],
		['con columnas repetidas', { columns: [column('opt', 'A'), column('opt', 'B')] }, 'columns'],
		['con número de Project no positivo', { project: { ...input().project, number: 0 } }, 'project.number'],
		[
			'con estimación y tiempo en el mismo campo',
			{ fieldMapping: { statusFieldId: 'F_status', estimateFieldId: 'F_n', timeSpentFieldId: 'F_n' } },
			'fieldMapping.timeSpentFieldId'
		],
		[
			'con el tiempo en el campo Status',
			{ fieldMapping: { statusFieldId: 'F_status', estimateFieldId: null, timeSpentFieldId: 'F_status' } },
			'fieldMapping.timeSpentFieldId'
		]
	] as const)('rechaza un Project %s', (_, overrides, field) => {
		expect(unwrapErr(GitHubProjectConfig.configure(input(overrides)))).toMatchObject({ kind: 'ValidationError', field });
	});
});

describe('Quitar un Project', () => {
	it('emite el evento con el Project que deja de seguirse', () => {
		const config = unwrap(GitHubProjectConfig.configure(input())).clearEvents();
		const removed = config.remove(at('2026-11-04T09:00:00Z'));
		expect(removed.domainEvents).toEqual([
			expect.objectContaining({ type: 'GitHubProjectRemoved', payload: { projectNodeId: 'PVT_1' } })
		]);
	});
});
