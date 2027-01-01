import { describe, expect, it } from 'vitest';
import artistsData from '../data/soundmap-artists.json';
import {
	calculateFeedback,
	calculateGuessScore,
	filterCandidates,
	findBestGuess,
	type Artist
} from './algorithm';

const artists = artistsData as Artist[];

/** Reference entropy: the original object+string-key implementation. */
function referenceScore(guess: Artist, candidates: Artist[]): number {
	if (candidates.length <= 1) return 0;
	const groups = new Map<string, number>();
	for (const target of candidates) {
		const f = calculateFeedback(guess, target);
		const key = `${f.debut}|${f.popularity}|${f.members}|${f.genre}|${f.country}|${f.gender}`;
		groups.set(key, (groups.get(key) || 0) + 1);
	}
	let entropy = 0;
	for (const count of groups.values()) {
		const p = count / candidates.length;
		entropy -= p * Math.log2(p);
	}
	return entropy;
}

describe('soundmap entropy scoring', () => {
	it('matches the reference implementation exactly', () => {
		const pools = [artists, artists.slice(0, 137), artists.slice(400, 460)];
		for (const pool of pools) {
			for (const guess of [pool[0], pool[pool.length - 1], artists[500]]) {
				expect(calculateGuessScore(guess, pool)).toBeCloseTo(
					referenceScore(guess, pool),
					12
				);
			}
		}
	});

	it('findBestGuess is deterministic and never repeats a previous guess', () => {
		const first = artists[0];
		const candidates = filterCandidates(artists, [
			{ artist: first, feedback: calculateFeedback(first, artists[123]) }
		]);
		const a = findBestGuess(artists, candidates, [first.name]);
		const b = findBestGuess(artists, candidates, [first.name]);
		expect(a).not.toBeNull();
		expect(a?.name).toBe(b?.name);
		expect(a?.name).not.toBe(first.name);
	});

	it('preserves ranking quality: chosen guess is within the candidate bonus of the best candidate', () => {
		// Simulate real add-guess states for several targets.
		for (const targetIndex of [7, 123, 500, 999]) {
			const target = artists[targetIndex];
			const opener = artists[42];
			const candidates = filterCandidates(artists, [
				{ artist: opener, feedback: calculateFeedback(opener, target) }
			]);
			if (candidates.length <= 1) continue;
			const chosen = findBestGuess(artists, candidates, [opener.name]);
			expect(chosen).not.toBeNull();
			const bestCandidateEntropy = Math.max(
				...candidates
					.filter((c) => c.name !== opener.name)
					.map((c) => calculateGuessScore(c, candidates))
			);
			// Chosen is either the best candidate or a probe that beat it by
			// >0.2, so its raw entropy is never materially below the best
			// candidate's (0.1 candidate bonus is the only slack).
			expect(calculateGuessScore(chosen!, candidates)).toBeGreaterThanOrEqual(
				bestCandidateEntropy - 0.1001
			);
		}
	});

	it('scores the worst case (full 1,000-artist pool) well under the old 1.6s', () => {
		const start = performance.now();
		const best = findBestGuess(artists, artists, []);
		const elapsed = performance.now() - start;
		expect(best).not.toBeNull();
		// Generous ceiling for shared CI CPUs; locally this is tens of ms.
		// The pre-fix implementation measured 1,604ms on the live page for a
		// smaller post-guess pool.
		expect(elapsed).toBeLessThan(500);
	});
});
