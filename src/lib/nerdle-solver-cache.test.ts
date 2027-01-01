import { describe, expect, it, vi } from 'vitest';
import { PromiseCache, nerdleSolveKey, nerdleValidateKey } from './nerdle-solver-cache';

describe('PromiseCache', () => {
	it('runs the loader once per key and shares concurrent calls', async () => {
		const cache = new PromiseCache<number>();
		const load = vi.fn(async () => 42);
		const [a, b] = await Promise.all([cache.fetch('k', load), cache.fetch('k', load)]);
		expect(a).toBe(42);
		expect(b).toBe(42);
		await cache.fetch('k', load);
		expect(load).toHaveBeenCalledTimes(1);
	});

	it('does not cache failures', async () => {
		const cache = new PromiseCache<number>();
		const load = vi
			.fn<() => Promise<number>>()
			.mockRejectedValueOnce(new Error('boom'))
			.mockResolvedValueOnce(7);
		await expect(cache.fetch('k', load)).rejects.toThrow('boom');
		await expect(cache.fetch('k', load)).resolves.toBe(7);
		expect(load).toHaveBeenCalledTimes(2);
	});

	it('evicts oldest entries past the bound', async () => {
		const cache = new PromiseCache<number>(2);
		await cache.fetch('a', async () => 1);
		await cache.fetch('b', async () => 2);
		await cache.fetch('c', async () => 3);
		expect(cache.size).toBe(2);
		const load = vi.fn(async () => 1);
		await cache.fetch('a', load);
		expect(load).toHaveBeenCalledTimes(1);
	});
});

describe('nerdle cache keys', () => {
	it('distinguishes mode, equation and feedback; starter state is stable', () => {
		expect(nerdleSolveKey('classic', [])).toBe(nerdleSolveKey('classic', []));
		expect(nerdleSolveKey('classic', [])).not.toBe(nerdleSolveKey('maxi', []));
		const guess = { equation: '43-28=15', feedback: [2, 0, 1, 0, 0, 0, 0, 0] };
		expect(nerdleSolveKey('classic', [guess])).not.toBe(
			nerdleSolveKey('classic', [{ ...guess, feedback: [0, 0, 1, 0, 0, 0, 0, 0] }])
		);
		expect(nerdleValidateKey('mini', '4*7=28')).not.toBe(
			nerdleValidateKey('classic', '4*7=28')
		);
	});
});
