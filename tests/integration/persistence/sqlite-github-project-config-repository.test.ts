import { beforeEach, describe, expect, it } from 'vitest';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import { GitHubProjectConfig } from '#core/domain/project/github-project-config';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import { testApp } from '../../support/app';
import { at, unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
const T0 = at('2026-11-03T09:00:00Z');

function aConfig(id: string, nodeId: string, number: number) {
	return unwrap(
		GitHubProjectConfig.configure({
			id: unwrap(ProjectConfigId.of(id)),
			project: { nodeId, ownerLogin: 'acme', ownerType: 'organization', number, title: `Board ${number}` },
			fieldMapping: { statusFieldId: 'F_status', estimateFieldId: null, timeSpentFieldId: 'F_spent' },
			columns: [unwrap(KanbanColumn.of('opt_b', 'Doing')), unwrap(KanbanColumn.of('opt_a', 'Todo'))],
			importFilter: { onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_a'] },
			timeFieldUnit: 'minutes',
			at: T0
		})
	);
}

beforeEach(() => {
	app = testApp();
});

describe('Repositorio de Projects configurados', () => {
	it('una configuración vuelve con su mapeo, su política de tiempo y las columnas en el orden de GitHub', async () => {
		const config = aConfig('cfg-1', 'PVT_1', 7);
		unwrap(await app.projectConfigs.create(config));

		const loaded = unwrap(await app.projectConfigs.findByProjectNodeId('PVT_1'))!;
		expect(loaded.id.value).toBe('cfg-1');
		expect(loaded.project).toEqual(config.project);
		expect(loaded.fieldMapping).toEqual(config.fieldMapping);
		expect(loaded.timeSync).toEqual(config.timeSync);
		expect(loaded.importFilter).toEqual({ onlyAssignedToMe: true, excludedColumnOptionIds: ['opt_a'] });
		expect(loaded.columns.map((c) => c.name)).toEqual(['Doing', 'Todo']);
		expect(loaded.createdAt.equals(T0)).toBe(true);
		expect(unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of('cfg-1'))))?.id.value).toBe('cfg-1');
		expect(unwrap(await app.projectConfigs.findByProjectNodeId('PVT_other'))).toBeNull();
	});

	it('findAll devuelve cada configuración con sus propias columnas, por orden de alta', async () => {
		unwrap(await app.projectConfigs.create(aConfig('cfg-1', 'PVT_1', 7)));
		app.clock.set('2026-11-03T10:00:00Z');
		unwrap(await app.projectConfigs.create(aConfig('cfg-2', 'PVT_2', 8)));
		const all = unwrap(await app.projectConfigs.findAll());
		expect(all.map((c) => [c.project.number, c.columns.length])).toEqual([
			[7, 2],
			[8, 2]
		]);
	});

	it('el alta y la baja quedan en el log de eventos, y la baja borra también las columnas', async () => {
		const config = aConfig('cfg-1', 'PVT_1', 7);
		unwrap(await app.projectConfigs.create(config));
		unwrap(await app.projectConfigs.delete(config.clearEvents().remove(at('2026-11-04T09:00:00Z'))));

		expect(unwrap(await app.projectConfigs.findAll())).toEqual([]);
		expect(app.db.raw.prepare('SELECT count(*) AS n FROM project_status_options').get()).toEqual({ n: 0 });
		expect(app.db.raw.prepare('SELECT event_type FROM domain_events ORDER BY seq').all()).toEqual([
			{ event_type: 'GitHubProjectConfigured' },
			{ event_type: 'GitHubProjectRemoved' }
		]);
	});

	it('borrar una configuración que ya no existe es NotFoundError y no deja evento', async () => {
		const config = aConfig('cfg-1', 'PVT_1', 7).clearEvents().remove(T0);
		expect(unwrapErr(await app.projectConfigs.delete(config)).kind).toBe('NotFoundError');
		expect(app.db.raw.prepare('SELECT count(*) AS n FROM domain_events').get()).toEqual({ n: 0 });
	});

	it('update guarda el filtro de importación y la última descarga', async () => {
		const config = aConfig('cfg-1', 'PVT_1', 7);
		unwrap(await app.projectConfigs.create(config));
		const later = at('2026-11-04T09:00:00Z');
		const changed = unwrap(
			config.clearEvents().changeImportFilter({ onlyAssignedToMe: false, excludedColumnOptionIds: ['opt_b'] }, later)
		).markPulled(later, { created: 3, updated: 0, removed: 0 });
		unwrap(await app.projectConfigs.update(changed));

		const loaded = unwrap(await app.projectConfigs.findById(config.id))!;
		expect(loaded.importFilter).toEqual({ onlyAssignedToMe: false, excludedColumnOptionIds: ['opt_b'] });
		expect(loaded.lastPulledAt?.epochMs).toBe(later.epochMs);
		expect(loaded.columns.map((c) => c.name)).toEqual(['Doing', 'Todo']);
	});

	it('update de una configuración que no existe es NotFoundError', async () => {
		expect(unwrapErr(await app.projectConfigs.update(aConfig('cfg-x', 'PVT_x', 9))).kind).toBe('NotFoundError');
	});

	it('el mismo Project no se puede dar de alta dos veces', async () => {
		unwrap(await app.projectConfigs.create(aConfig('cfg-1', 'PVT_1', 7)));
		expect(unwrapErr(await app.projectConfigs.create(aConfig('cfg-2', 'PVT_1', 7))).kind).toBe('StorageError');
	});

	it('priority options with the wrong shape are a StorageError, not a project without priorities', async () => {
		unwrap(await app.projectConfigs.create(aConfig('cfg-1', 'PVT_1', 7)));
		app.db.raw.prepare(`UPDATE github_project_configs SET priority_options = ? WHERE id = 'cfg-1'`).run('[{"optionId": 1}]');
		expect(unwrapErr(await app.projectConfigs.findById(unwrap(ProjectConfigId.of('cfg-1')))).kind).toBe('StorageError');
	});
});
