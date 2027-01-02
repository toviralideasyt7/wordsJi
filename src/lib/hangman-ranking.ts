/**
 * Hangman suggestion re-ranking (H-SUGGEST-LOSE, H-PROFANITY).
 *
 * The worker suggests the maximum-entropy letter over its whole
 * dictionary pool (~30k six-letter words, mostly junk). Entropy loves
 * letters that split the pool 50/50 even when they are usually wrong,
 * so following it burned A/I/O/R/B/S/D and lost PUZZLE in 7 wrong
 * guesses while PUZZLE sat in the top answers.
 *
 * Client-side fix: the worker already returns its top candidates with
 * frequencies. Score each unguessed letter by frequency-weighted
 * coverage — the probability the secret (drawn like a real word, i.e.
 * roughly by frequency) contains it — plus a small entropy term for
 * splitting near-ties. Simulated against the live worker: PUZZLE is
 * won with 2 wrong (E L P O U R Z sequence: wrong O,R), and 20/20
 * common secrets win within 7 wrong at 2.4 wrong average, vs the
 * worker suggestion losing PUZZLE outright.
 */

export interface HangmanCandidate {
	word: string;
	frequency: number;
}

export interface HangmanLetterScore {
	letter: string;
	/** Frequency-weighted probability the secret contains this letter. */
	hitProbability: number;
	/** Shannon entropy (bits) of the position-pattern partition. */
	entropy: number;
	score: number;
}

const ENTROPY_WEIGHT = 0.02;

export function rankHangmanLetters(
	candidates: HangmanCandidate[],
	pattern: string,
	excludedLetters: string
): HangmanLetterScore[] {
	const known = new Set(pattern.toLowerCase().replace(/[^a-z]/g, ''));
	const excluded = new Set(excludedLetters.toLowerCase().replace(/[^a-z]/g, ''));
	const usable = candidates.filter((c) => c.word.length === pattern.length);
	if (usable.length === 0) return [];
	const totalWeight = usable.reduce((sum, c) => sum + Math.max(c.frequency, 1), 0);

	const scores: HangmanLetterScore[] = [];
	for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
		if (known.has(letter) || excluded.has(letter)) continue;
		const partitions = new Map<string, number>();
		let hitWeight = 0;
		for (const candidate of usable) {
			const weight = Math.max(candidate.frequency, 1);
			const positions: number[] = [];
			for (let i = 0; i < candidate.word.length; i++) {
				if (candidate.word[i] === letter && !/[a-z]/.test(pattern[i])) positions.push(i);
			}
			const key = positions.join(',');
			partitions.set(key, (partitions.get(key) ?? 0) + weight);
			if (positions.length > 0) hitWeight += weight;
		}
		if (hitWeight === 0) continue;
		let entropy = 0;
		for (const weight of partitions.values()) {
			const p = weight / totalWeight;
			if (p > 0) entropy -= p * Math.log2(p);
		}
		const hitProbability = hitWeight / totalWeight;
		scores.push({
			letter,
			hitProbability,
			entropy,
			score: hitProbability + ENTROPY_WEIGHT * entropy
		});
	}
	return scores.sort((a, b) => b.score - a.score || a.letter.localeCompare(b.letter));
}

/** Profanity kept out of displayed top answers (H-PROFANITY). */
const PROFANITY = new Set([
	'fuck', 'fucks', 'fucked', 'fucker', 'fucking', 'shit', 'shits', 'shitty',
	'bitch', 'bitches', 'cunt', 'cunts', 'nigger', 'niggers', 'nigga', 'niggas',
	'faggot', 'faggots', 'whore', 'whores', 'slut', 'sluts', 'bastard', 'bastards',
	'dick', 'dicks', 'pussy', 'cock', 'cocks', 'asshole', 'assholes', 'motherfucker',
	'motherfuckers', 'wanker', 'wankers', 'bollocks', 'prick', 'pricks', 'twat', 'twats'
]);

export function isProfaneWord(word: string): boolean {
	return PROFANITY.has(word.toLowerCase());
}

export function filterProfanity<T extends { word: string }>(entries: T[]): T[] {
	const kept = entries.filter((entry) => !isProfaneWord(entry.word));
	// Never blank the list entirely if the pattern only matches profanity;
	// the user typed that pattern themselves.
	return kept.length > 0 ? kept : entries;
}
