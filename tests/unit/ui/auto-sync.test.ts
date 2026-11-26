import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAutoSync } from '../../../src/ui/auto-sync';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Sincronización automática', () => {
	it('sincroniza al arrancar y después en cada intervalo hasta que se detiene', async () => {
		const run = vi.fn(async () => {});
		const stop = startAutoSync(run, 1000);
		expect(run).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(2500);
		expect(run).toHaveBeenCalledTimes(3);
		stop();
		await vi.advanceTimersByTimeAsync(5000);
		expect(run).toHaveBeenCalledTimes(3);
	});

	it('no solapa ejecuciones: si la anterior sigue en marcha, ese turno se salta', async () => {
		let finish: () => void = () => {};
		const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
		const stop = startAutoSync(run, 1000);
		await vi.advanceTimersByTimeAsync(3000);
		expect(run).toHaveBeenCalledTimes(1);
		finish();
		await vi.advanceTimersByTimeAsync(1000);
		expect(run).toHaveBeenCalledTimes(2);
		stop();
	});

	it('un fallo en una ejecución no detiene las siguientes', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const run = vi.fn(async () => {
			throw new Error('boom');
		});
		const stop = startAutoSync(run, 1000);
		await vi.advanceTimersByTimeAsync(1000);
		expect(run).toHaveBeenCalledTimes(2);
		expect(logged).toHaveBeenCalledTimes(2);
		stop();
		logged.mockRestore();
	});
});
