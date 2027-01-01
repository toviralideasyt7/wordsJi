import { describe, expect, it, vi } from 'vitest';
import { onVisible } from './on-visible';

describe('onVisible', () => {
	it('runs immediately without an element', () => {
		const callback = vi.fn();
		onVisible(null, callback);
		expect(callback).toHaveBeenCalledTimes(1);
	});

	it('waits for intersection, then runs exactly once', () => {
		let observerCallback: IntersectionObserverCallback | null = null;
		const disconnect = vi.fn();
		class FakeObserver {
			constructor(callback: IntersectionObserverCallback) {
				observerCallback = callback;
			}
			observe = vi.fn();
			disconnect = disconnect;
			unobserve = vi.fn();
		}
		vi.stubGlobal('IntersectionObserver', FakeObserver);
		try {
			const callback = vi.fn();
			const element = document.createElement('div');
			onVisible(element, callback);
			expect(callback).not.toHaveBeenCalled();
			observerCallback!(
				[{ isIntersecting: false } as IntersectionObserverEntry],
				{} as IntersectionObserver
			);
			expect(callback).not.toHaveBeenCalled();
			observerCallback!(
				[{ isIntersecting: true } as IntersectionObserverEntry],
				{} as IntersectionObserver
			);
			observerCallback!(
				[{ isIntersecting: true } as IntersectionObserverEntry],
				{} as IntersectionObserver
			);
			expect(callback).toHaveBeenCalledTimes(1);
			expect(disconnect).toHaveBeenCalled();
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
