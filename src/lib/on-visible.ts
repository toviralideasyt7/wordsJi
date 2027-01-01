/**
 * Run `callback` once when `element` approaches the viewport (400px root
 * margin, same gate WordlebotWasmClient uses), so solver data/WASM downloads
 * do not compete with LCP for visitors who never scroll to the solver.
 * Falls back to running immediately where IntersectionObserver is missing.
 * Returns a cleanup function.
 */
export function onVisible(
	element: Element | null | undefined,
	callback: () => void,
	rootMargin = '400px'
): () => void {
	if (!element || typeof IntersectionObserver === 'undefined') {
		callback();
		return () => {};
	}
	let done = false;
	const observer = new IntersectionObserver(
		(entries) => {
			if (!done && entries.some((entry) => entry.isIntersecting)) {
				done = true;
				observer.disconnect();
				callback();
			}
		},
		{ rootMargin }
	);
	observer.observe(element);
	return () => observer.disconnect();
}
