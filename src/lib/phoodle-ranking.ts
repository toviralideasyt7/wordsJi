/**
 * Phoodle suggestion re-ranking (PH-JUNK). The WASM solver ranks by
 * raw entropy over a 13,064-word dictionary pool, so its best guess
 * after PIZZA .Y... was TEILS (freq_score 30, entropy 5.675) ahead of
 * TRIES (freq_score 138, entropy 5.667) — a 0.008-bit edge for a word
 * no player would guess and the answer almost never is. Like the
 * Wordle-family common-word penalty, entropy is docked by frequency
 * tier so plausible common/food words win near-ties, while a junk
 * word with a genuinely large entropy edge can still surface.
 */
export interface PhoodleSuggestionLike {
	word: string;
	entropy?: number;
	expected_remaining?: number;
	is_possible_answer: boolean;
	freq_score?: number;
}

/** Entropy penalty in bits by WASM freq_score tier. */
export function phoodleFreqPenalty(freqScore: number | undefined): number {
	// Loop-3 stronger prune: 0.12 still let junk tail the best list.
	if (freqScore === undefined) return 0.1;
	if (freqScore >= 100) return 0;
	if (freqScore >= 50) return 0.08;
	return 0.25;
}

export function rankPhoodleSuggestions<T extends PhoodleSuggestionLike>(suggestions: T[]): T[] {
	return [...suggestions].sort((a, b) => {
		const adjustedA = (a.entropy ?? 0) - phoodleFreqPenalty(a.freq_score);
		const adjustedB = (b.entropy ?? 0) - phoodleFreqPenalty(b.freq_score);
		if (adjustedB !== adjustedA) return adjustedB - adjustedA;
		// Prefer a possible answer, then the more frequent word.
		if (a.is_possible_answer !== b.is_possible_answer) return a.is_possible_answer ? -1 : 1;
		return (b.freq_score ?? 0) - (a.freq_score ?? 0);
	});
}

/**
 * Order candidate answers common-first (stable within each group).
 * The WASM list is alphabetical, so its first 50 of 1,197 were
 * junk-heavy B-words (BEEDI/BENIS/BLIMY...); common words the answer
 * could plausibly be now lead, junk stays visible after them.
 */
export function orderPhoodleCandidates(candidates: string[], commonWords: Set<string>): string[] {
	const common = candidates.filter((word) => commonWords.has(word.toLowerCase()));
	const rest = candidates.filter((word) => !commonWords.has(word.toLowerCase()));
	return [...common, ...rest];
}

/** Drop junk starters (SALET/PRATE/CARLE) when enough common ones remain. */
export function filterPhoodleStarters(starters: string[], commonWords: Set<string>): string[] {
	const common = starters.filter((word) => commonWords.has(word.toLowerCase()));
	return common.length >= 3 ? common : starters;
}

/**
 * Order candidates by real frequency rank (common-words.txt), junk
 * absent from the list last. The 2,000-word daily set could not
 * separate FIZZY (rank 24,473, the Jan 2 answer) from BIZZO (absent):
 * both were "not common" and alphabetical order put BIZZO first.
 */
export function orderPhoodleCandidatesByRank(
	candidates: string[],
	ranks: Map<string, number>
): string[] {
	return [...candidates].sort((a, b) => {
		const rankA = ranks.get(a.toUpperCase()) ?? Number.POSITIVE_INFINITY;
		const rankB = ranks.get(b.toUpperCase()) ?? Number.POSITIVE_INFINITY;
		return rankA - rankB || a.localeCompare(b);
	});
}
