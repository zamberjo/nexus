import { describe, expect, it } from 'vitest';
import { SETTINGS_SECTIONS, sectionForKey, settingsSection } from '../../../src/ui/settings-sections';

describe('Subpáginas de Ajustes', () => {
	it('son seis, en el orden de sus atajos 1–6', () => {
		expect(SETTINGS_SECTIONS.map((s) => s.id)).toEqual(['apariencia', 'preferencias', 'cuenta', 'projects', 'inbox', 'datos']);
		expect(['1', '4', '6'].map(sectionForKey)).toEqual(['apariencia', 'projects', 'datos']);
		expect([sectionForKey('7'), sectionForKey('a'), sectionForKey('0')]).toEqual([null, null, null]);
	});

	it('una sección desconocida no existe', () => {
		expect(settingsSection('cuenta')?.title).toBe('Cuenta de GitHub');
		expect(settingsSection('nada')).toBeNull();
		expect(settingsSection(undefined)).toBeNull();
	});
});
