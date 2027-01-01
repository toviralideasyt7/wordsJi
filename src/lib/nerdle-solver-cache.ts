/**
 * In-page memoization for the Nerdle solver worker calls.
 *
 * Before this, every mode switch refetched the (never-changing) starter
 * suggestions, every Calculate re-POSTed identical board states, and every
 * add-guess re-validated equations already checked. Quad mode fanned out to
 * 4 parallel POSTs per calculate with nothing cached.
 *
 * Promises are cached (not just results) so concurrent identical requests
 * share one fetch; failures are evicted so a retry really retries. The cache
 * is bounded FIFO so a long session cannot grow it without limit.
 */
export class PromiseCache<V> {
	#entries = new Map<string, Promise<V>>();
	#maxEntries: number;

	constructor(maxEntries = 64) {
		this.#maxEntries = maxEntries;
	}

	get size(): number {
		return this.#entries.size;
	}

	/** Return the cached promise for `key`, or run `load` once and cache it. */
	fetch(key: string, load: () => Promise<V>): Promise<V> {
		const cached = this.#entries.get(key);
		if (cached) return cached;

		const promise = load().catch((error: unknown) => {
			// Do not cache failures: the next attempt must hit the network.
			if (this.#entries.get(key) === promise) this.#entries.delete(key);
			throw error;
		});
		this.#entries.set(key, promise);

		while (this.#entries.size > this.#maxEntries) {
			const oldest = this.#entries.keys().next().value;
			if (oldest === undefined) break;
			this.#entries.delete(oldest);
		}
		return promise;
	}

	clear(): void {
		this.#entries.clear();
	}
}

export interface NerdleGuessKeyInput {
	equation: string;
	feedback: number[];
}

/** Cache key for one board's /solve request. Starter state = empty guesses. */
export function nerdleSolveKey(baseMode: string, guesses: NerdleGuessKeyInput[]): string {
	return `solve:${baseMode}:${guesses
		.map((guess) => `${guess.equation}=${guess.feedback.join('')}`)
		.join('|')}`;
}

/** Cache key for one /validate request. */
export function nerdleValidateKey(baseMode: string, equation: string): string {
	return `validate:${baseMode}:${equation}`;
}
