import { describe, expect, it } from 'vitest';
import { paletteMarks } from '../../../src/ui/palette-marks';

describe('Highlighting the search in the palette', () => {
	it('marks every occurrence ignoring case and keeps the original text', () => {
		expect(paletteMarks('Error al exportar Facturas y facturas', 'fact')).toEqual([
			{ text: 'Error al exportar ', hit: false },
			{ text: 'Fact', hit: true },
			{ text: 'uras y ', hit: false },
			{ text: 'fact', hit: true },
			{ text: 'uras', hit: false }
		]);
	});

	it('with no search or no matches, the whole text', () => {
		expect(paletteMarks('Migrar', '')).toEqual([{ text: 'Migrar', hit: false }]);
		expect(paletteMarks('Migrar', 'xyz')).toEqual([{ text: 'Migrar', hit: false }]);
	});
});
