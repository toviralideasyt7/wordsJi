/**
 * Hangman letter ranking and honest letter stats.
 *
 * History: the worker suggests the maximum-entropy letter over its whole
 * dictionary pool (~30k six-letter words, mostly junk). Entropy loves
 * letters that split the pool 50/50 even when they are usually wrong,
 * so following it burned A/I/O/R/B/S/D and lost PUZZLE in 7 wrong
 * guesses while PUZZLE sat in the top answers (H-SUGGEST-LOSE). The
 * first client fix ranked letters by frequency-weighted coverage over
 * the worker's top-100 candidates — which won PUZZLE, but presented
 * popularity-weighted percentages as plain likelihoods ("T 100% in ~12
 * words" while listed candidates lacked T), computed stats over the
 * capped top-100 subset without disclosing the cap, and ranked
 * zero-information letters (in every candidate, entropy 0) first as
 * "best next guess" (loop-4 g/i/j).
 *
 * Current model: the worker returns letter stats over the FULL filtered
 * match set — honest `count` of matches containing each letter, plus a
 * popularity-`weightedProbability`. Display always shows the honest
 * "in X of Y matches" count; the weighted figure is only shown
 * labelled as popularity-weighted. Ranking scores discriminating
 * letters by weighted hit probability plus a small information-gain
 * term; guaranteed letters (in every match) are reported separately
 * as safe-but-uninformative, never ranked first.
 */

export interface HangmanCandidate {
	word: string;
	frequency: number;
}

export interface HangmanLetterScore {
	letter: string;
	/** Frequency-weighted probability the secret contains this letter. */
	hitProbability: number;
	/** Shannon entropy (bits) of the present/absent split. */
	entropy: number;
	score: number;
}

/** One letter's stats over a match set, as returned by the worker. */
export interface HangmanLetterStat {
	letter: string;
	/** Matches containing this letter (honest count over the full set). */
	count: number;
	/** count / totalMatches. */
	probability: number;
	/** Popularity-weighted share of matches containing this letter. */
	weightedProbability?: number;
	/** Information gain (bits) of the present/absent split; 0 if in all/none. */
	infoGain: number;
}

export interface RankedHangmanLetter extends HangmanLetterStat {
	/** In every match: a safe guess that splits nothing. */
	guaranteed: boolean;
	score: number;
}

const INFO_GAIN_WEIGHT = 0.1;

function letterSet(value: string): Set<string> {
	return new Set(value.toLowerCase().replace(/[^a-z]/g, ''));
}

/**
 * Split letter stats into discriminating letters (present in some but
 * not all matches, best first) and guaranteed letters (present in
 * every match). Guaranteed letters are safe guesses but carry zero
 * information, so they are never ranked ahead of discriminating ones.
 */
export function rankLetterStats(
	stats: HangmanLetterStat[],
	totalMatches: number
): { discriminating: RankedHangmanLetter[]; guaranteed: RankedHangmanLetter[] } {
	const discriminating: RankedHangmanLetter[] = [];
	const guaranteed: RankedHangmanLetter[] = [];
	for (const stat of stats) {
		if (stat.count <= 0 || totalMatches <= 0) continue;
		const isGuaranteed = stat.count >= totalMatches;
		const ranked: RankedHangmanLetter = {
			...stat,
			guaranteed: isGuaranteed,
			score: (stat.weightedProbability ?? stat.probability) + INFO_GAIN_WEIGHT * stat.infoGain
		};
		(isGuaranteed ? guaranteed : discriminating).push(ranked);
	}
	discriminating.sort((a, b) => b.score - a.score || a.letter.localeCompare(b.letter));
	guaranteed.sort((a, b) => a.letter.localeCompare(b.letter));
	return { discriminating, guaranteed };
}

/**
 * Exact letter stats over a candidate list the client already holds
 * (fallback when the worker response carries no full-set stats and
 * every match is listed). Counts are over exactly these candidates.
 */
export function letterStatsFromCandidates(
	candidates: HangmanCandidate[],
	pattern: string,
	excludedLetters: string,
	includedLetters = ''
): HangmanLetterStat[] {
	const known = new Set([...letterSet(pattern), ...letterSet(includedLetters)]);
	const excluded = letterSet(excludedLetters);
	const usable = candidates.filter((c) => c.word.length === pattern.length);
	if (usable.length === 0) return [];
	const totalWeight = usable.reduce((sum, c) => sum + Math.max(c.frequency, 1), 0);
	const stats: HangmanLetterStat[] = [];
	for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
		if (known.has(letter) || excluded.has(letter)) continue;
		let count = 0;
		let weightedCount = 0;
		for (const candidate of usable) {
			if (candidate.word.includes(letter)) {
				count += 1;
				weightedCount += Math.max(candidate.frequency, 1);
			}
		}
		if (count === 0) continue;
		const probability = count / usable.length;
		stats.push({
			letter,
			count,
			probability,
			weightedProbability: weightedCount / totalWeight,
			infoGain:
				probability > 0 && probability < 1
					? -probability * Math.log2(probability) -
						(1 - probability) * Math.log2(1 - probability)
					: 0
		});
	}
	return stats;
}

/**
 * Drop candidates that violate hangman reveal rules: a blank position
 * cannot hold a wrong letter or a letter already revealed elsewhere in
 * the pattern (a correct guess reveals every occurrence, so
 * _E________ rules out any word with a second E in a blank). The
 * worker enforces this too; the client re-checks so a stale worker
 * response can never list leaked candidates.
 */
export function filterRevealedLeakage<T extends { word: string }>(
	entries: T[],
	pattern: string,
	excludedLetters: string,
	includedLetters = ''
): T[] {
	const normalized = pattern.toLowerCase().replace(/[?*-]/g, '_');
	const revealed = letterSet(normalized);
	const excluded = letterSet(excludedLetters);
	const included = letterSet(includedLetters);
	return entries.filter((entry) => {
		const word = entry.word.toLowerCase();
		if (word.length !== normalized.length) return false;
		for (let i = 0; i < word.length; i++) {
			if (normalized[i] !== '_') {
				if (word[i] !== normalized[i]) return false;
			} else if (excluded.has(word[i]) || revealed.has(word[i])) {
				return false;
			}
		}
		for (const letter of included) {
			if (!word.includes(letter)) return false;
		}
		return true;
	});
}

/** Disclosure line for the worker's top-N cap, or null when uncapped. */
export function capDisclosure(shown: number, totalMatches: number): string | null {
	if (totalMatches <= shown) return null;
	return `Showing the top ${shown.toLocaleString()} of ${totalMatches.toLocaleString()} matches, ranked by popularity. Letter stats below cover all ${totalMatches.toLocaleString()} matches.`;
}

export type HangmanLetterState = 'unknown' | 'correct' | 'wrong' | 'revealed';

export function hangmanLetterState(
	letter: string,
	pattern: string,
	includedLetters: string,
	excludedLetters: string
): HangmanLetterState {
	const normalized = letter.toLowerCase();
	if (letterSet(pattern).has(normalized)) return 'revealed';
	if (letterSet(includedLetters).has(normalized)) return 'correct';
	if (letterSet(excludedLetters).has(normalized)) return 'wrong';
	return 'unknown';
}

/**
 * Cycle a letter unknown -> correct (in word, position unknown) ->
 * wrong -> unknown for the A-Z entry grid. Letters already revealed
 * in the pattern cannot cycle (edit the pattern to change them);
 * returns null for those.
 */
export function cycleHangmanLetter(
	letter: string,
	pattern: string,
	includedLetters: string,
	excludedLetters: string
): { includedLetters: string; excludedLetters: string } | null {
	const normalized = letter.toLowerCase();
	const state = hangmanLetterState(normalized, pattern, includedLetters, excludedLetters);
	if (state === 'revealed') return null;
	const included = letterSet(includedLetters);
	const excluded = letterSet(excludedLetters);
	if (state === 'unknown') included.add(normalized);
	else if (state === 'correct') {
		included.delete(normalized);
		excluded.add(normalized);
	} else excluded.delete(normalized);
	return {
		includedLetters: [...included].sort().join(''),
		excludedLetters: [...excluded].sort().join('')
	};
}

/**
 * Rank letters over a candidate list held by the client. Guaranteed
 * letters (in every candidate) sort after all discriminating letters.
 */
export function rankHangmanLetters(
	candidates: HangmanCandidate[],
	pattern: string,
	excludedLetters: string,
	includedLetters = ''
): HangmanLetterScore[] {
	const usable = candidates.filter((c) => c.word.length === pattern.length);
	const stats = letterStatsFromCandidates(candidates, pattern, excludedLetters, includedLetters);
	const { discriminating, guaranteed } = rankLetterStats(stats, usable.length);
	return [...discriminating, ...guaranteed].map((entry) => ({
		letter: entry.letter,
		hitProbability: entry.weightedProbability ?? entry.probability,
		entropy: entry.infoGain,
		score: entry.score
	}));
}

export { isProfaneWord } from './profanity';
import { isProfaneWord } from './profanity';

export function filterProfanity<T extends { word: string }>(entries: T[]): T[] {
	const kept = entries.filter((entry) => !isProfaneWord(entry.word));
	// Never blank the list entirely if the pattern only matches profanity;
	// the user typed that pattern themselves.
	return kept.length > 0 ? kept : entries;
}
