import { describe, expect, it } from 'vitest';
import { paletteMarks } from '../../../src/ui/palette-marks';

describe('Resaltado de la búsqueda en la paleta', () => {
	it('marca cada aparición sin distinguir mayúsculas y conserva el texto original', () => {
		expect(paletteMarks('Error al exportar Facturas y facturas', 'fact')).toEqual([
			{ text: 'Error al exportar ', hit: false },
			{ text: 'Fact', hit: true },
			{ text: 'uras y ', hit: false },
			{ text: 'fact', hit: true },
			{ text: 'uras', hit: false }
		]);
	});

	it('sin búsqueda o sin coincidencias, el texto entero', () => {
		expect(paletteMarks('Migrar', '')).toEqual([{ text: 'Migrar', hit: false }]);
		expect(paletteMarks('Migrar', 'xyz')).toEqual([{ text: 'Migrar', hit: false }]);
	});
});
