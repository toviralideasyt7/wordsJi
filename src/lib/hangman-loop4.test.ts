import { describe, expect, it } from 'vitest';
import {
	capDisclosure,
	cycleHangmanLetter,
	filterRevealedLeakage,
	hangmanLetterState,
	letterStatsFromCandidates,
	rankHangmanLetters,
	rankLetterStats,
	type HangmanLetterStat
} from '$lib/hangman-ranking';

describe('hangman loop-4 (h) revealed-letter leakage', () => {
	it('_E________ drops candidates with a second E in a blank position', () => {
		const entries = [
			{ word: 'definitely' }, // extra E in blanks
			{ word: 'perihelion' }, // extra E at position 6
			{ word: 'restaurant' }, // E only at position 2
			{ word: 'recitation' },
			{ word: 'seminarian' }
		];
		const kept = filterRevealedLeakage(entries, '_e________', '').map((e) => e.word);
		expect(kept).toEqual(['restaurant', 'recitation', 'seminarian']);
	});

	it('blanks also exclude wrong letters, and included letters must appear', () => {
		const entries = [{ word: 'restaurant' }, { word: 'recitation' }, { word: 'seminarian' }];
		expect(
			filterRevealedLeakage(entries, '_e________', 's').map((e) => e.word)
		).toEqual(['recitation']);
		expect(
			filterRevealedLeakage(entries, '_e________', '', 'c').map((e) => e.word)
		).toEqual(['recitation']);
	});

	it('pattern letters in their revealed positions are kept', () => {
		const entries = [{ word: 'recitation' }, { word: 'dedication' }, { word: 'levitation' }];
		// _E_I_A_ION: blanks are positions 1,3,5,7 — none may hold e/i/a/o/n.
		expect(
			filterRevealedLeakage(entries, '_e_i_a_ion', '').map((e) => e.word)
		).toEqual(['recitation', 'dedication', 'levitation']);
	});
});

describe('hangman loop-4 (i) honest percentages', () => {
	// Reconstructed late-game state from the RECITATION evidence: a small
	// candidate set where T is in only some candidates and H in one.
	const candidates = [
		{ word: 'recitation', frequency: 5000 },
		{ word: 'seminarian', frequency: 3000 },
		{ word: 'perihelion', frequency: 2000 },
		{ word: 'dedication', frequency: 9000 }
	];

	it('counts are exact shares of the candidate set, never inflated', () => {
		const stats = letterStatsFromCandidates(candidates, '_e________', '');
		const t = stats.find((s) => s.letter === 't');
		const h = stats.find((s) => s.letter === 'h');
		// T is in recitation + dedication only: 2 of 4, not "100%".
		expect(t?.count).toBe(2);
		expect(t?.probability).toBe(0.5);
		// H is in perihelion only: 1 of 4, not "83%".
		expect(h?.count).toBe(1);
		expect(h?.probability).toBe(0.25);
		for (const stat of stats) {
			expect(stat.probability).toBe(stat.count / candidates.length);
		}
	});

	it('popularity weighting is a separate, labelled field', () => {
		const stats = letterStatsFromCandidates(candidates, '_e________', '');
		const t = stats.find((s) => s.letter === 't');
		// Weighted by frequency T looks likelier than its honest 2-of-4
		// share; the two figures must not be conflated.
		expect(t?.weightedProbability).toBeGreaterThan(0.5);
		expect(t?.probability).toBe(0.5);
	});

	it('known, correct and wrong letters get no stats row', () => {
		const stats = letterStatsFromCandidates(candidates, '_e________', 'x', 'a');
		const letters = stats.map((s) => s.letter);
		expect(letters).not.toContain('e'); // revealed in pattern
		expect(letters).not.toContain('a'); // marked correct (included)
		expect(letters).not.toContain('x'); // marked wrong
	});
});

describe('hangman loop-4 (j) zero-information letters are not "best"', () => {
	it('guaranteed letters are separated and never ranked first', () => {
		// A and O in every candidate (entropy 0); T/H discriminate.
		const stats: HangmanLetterStat[] = [
			{ letter: 'a', count: 4, probability: 1, weightedProbability: 1, infoGain: 0 },
			{ letter: 'o', count: 4, probability: 1, weightedProbability: 1, infoGain: 0 },
			{ letter: 't', count: 2, probability: 0.5, weightedProbability: 0.7, infoGain: 1 },
			{ letter: 'h', count: 1, probability: 0.25, weightedProbability: 0.1, infoGain: 0.81 }
		];
		const { discriminating, guaranteed } = rankLetterStats(stats, 4);
		expect(discriminating.map((s) => s.letter)).toEqual(['t', 'h']);
		expect(guaranteed.map((s) => s.letter)).toEqual(['a', 'o']);
		expect(guaranteed.every((s) => s.guaranteed)).toBe(true);
	});

	it('rankHangmanLetters also puts guaranteed letters last', () => {
		const candidates = [
			{ word: 'recitation', frequency: 5000 },
			{ word: 'dedication', frequency: 9000 }
		];
		const ranking = rankHangmanLetters(candidates, '_e________', '');
		// a/i/o/n/t are in both words; r/c vs d discriminate.
		const letters = ranking.map((r) => r.letter);
		expect(['r', 'c', 'd']).toContain(letters[0]);
		expect(letters.indexOf('a')).toBeGreaterThan(letters.indexOf('r'));
		expect(letters.indexOf('o')).toBeGreaterThan(letters.indexOf('d'));
	});
});

describe('hangman loop-4 (g) cap disclosure', () => {
	it('discloses the top-100 cap against the full match count', () => {
		expect(capDisclosure(100, 45872)).toContain('top 100 of 45,872 matches');
		expect(capDisclosure(100, 45872)).toContain('cover all 45,872 matches');
	});

	it('no disclosure needed when every match is shown', () => {
		expect(capDisclosure(14, 14)).toBeNull();
		expect(capDisclosure(0, 0)).toBeNull();
	});
});

describe('hangman loop-4 (k) guessed-letter grid cycling', () => {
	it('cycles unknown -> correct -> wrong -> unknown', () => {
		let state = cycleHangmanLetter('a', '_e________', '', '');
		expect(state).toEqual({ includedLetters: 'a', excludedLetters: '' });
		state = cycleHangmanLetter('a', '_e________', state!.includedLetters, state!.excludedLetters);
		expect(state).toEqual({ includedLetters: '', excludedLetters: 'a' });
		state = cycleHangmanLetter('a', '_e________', state!.includedLetters, state!.excludedLetters);
		expect(state).toEqual({ includedLetters: '', excludedLetters: '' });
	});

	it('letters revealed in the pattern cannot cycle', () => {
		expect(cycleHangmanLetter('e', '_e________', '', '')).toBeNull();
		expect(hangmanLetterState('e', '_e________', '', '')).toBe('revealed');
		expect(hangmanLetterState('a', '_e________', 'a', '')).toBe('correct');
		expect(hangmanLetterState('x', '_e________', '', 'x')).toBe('wrong');
	});
});
