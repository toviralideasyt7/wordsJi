import type {
	SolverDataset,
	SolverResponse,
	SolverState,
	SolverSuggestion,
	SolverTurn
} from './types';

/**
 * Pure solver logic that lives in TypeScript instead of the WASM engine.
 *
 * Why this exists (2027-01-01 solver QA, family-wordle report):
 * - The WASM xordle filter returns zero candidates for every state, including
 *   the empty board, so xordle filtering/ranking is done here.
 * - The WASM "average guesses" simulation takes ~68s on an 11-letter first
 *   calculate (22s at 4 letters, ~14s at 7/9, ~10s woodle) because it
 *   simulates full games for every probe word. Ranking by expected
 *   remaining candidates over a capped probe pool is milliseconds and the
 *   metric shown to the user is the metric actually computed.
 * - Several WASM suggestion lists are unsorted, mix units in one list, or
 *   carry a placeholder 0.10% solve rate; normalizeSuggestions fixes the
 *   presentation without inventing numbers.
 */

export type FeedbackChar = 'B' | 'G' | 'Y' | 'X';

/**
 * Games that open with a clue row the player did not choose. The clue can
 * be random letters (Warmle day 1737 opened UYVLM), so the first row must
 * accept any letters of the right length or its information cannot be
 * entered at all. Later rows are the player's own guesses and stay
 * bank-validated like every other game.
 */
export const CLUE_ROW_GAMES: ReadonlySet<string> = new Set([
	'fibble',
	'warmle',
	'xordle',
	'hardle'
]);

const allowedGuessSets = new WeakMap<SolverDataset, Set<string>>();

/** May `guess` be added as turn `turnIndex` (0-based) in this game? */
export function isAllowedGuess(
	game: string,
	dataset: SolverDataset,
	guess: string,
	turnIndex: number
): boolean {
	if (guess.length !== dataset.length || !/^[A-Z]+$/.test(guess)) return false;
	if (turnIndex === 0 && CLUE_ROW_GAMES.has(game)) return true;
	let allowed = allowedGuessSets.get(dataset);
	if (!allowed) {
		allowed = new Set(dataset.guesses);
		allowedGuessSets.set(dataset, allowed);
	}
	return allowed.has(guess);
}

/** Standard duplicate-aware Wordle feedback of `guess` against `secret`. */
const feedbackCounts = new Int8Array(26);
export function standardFeedback(guess: string, secret: string): string {
	const result: string[] = new Array(guess.length).fill('B');
	const touched: number[] = [];
	for (let i = 0; i < guess.length; i++) {
		if (guess[i] === secret[i]) {
			result[i] = 'G';
		} else {
			const code = secret.charCodeAt(i) - 65;
			if (feedbackCounts[code] === 0) touched.push(code);
			feedbackCounts[code]++;
		}
	}
	for (let i = 0; i < guess.length; i++) {
		if (result[i] === 'G') continue;
		const code = guess.charCodeAt(i) - 65;
		if (feedbackCounts[code] > 0) {
			result[i] = 'Y';
			feedbackCounts[code]--;
		}
	}
	for (const code of touched) feedbackCounts[code] = 0;
	return result.join('');
}

function countChar(value: string, char: string): number {
	let count = 0;
	for (const item of value) if (item === char) count++;
	return count;
}

/**
 * Is `candidate` consistent with one entered turn on one board, under the
 * variant's feedback rules? Xordle is pair-based and handled separately.
 */
export function candidateMatchesTurn(
	state: Pick<SolverState, 'game' | 'feedbackMode' | 'warmleDistance'>,
	guess: string,
	entered: string,
	candidate: string
): boolean {
	switch (state.feedbackMode) {
		case 'woodle':
		case 'hardle': {
			// Count-only feedback (Woodle exact/misplaced, Hardle correct-spot/
			// wrong-spot): the entered string encodes the two counts as that
			// many G and Y characters; positions carry no meaning. Duplicate
			// letters follow standardFeedback, so a repeated letter only
			// counts as many times as the answer contains it.
			const actual = standardFeedback(guess, candidate);
			return (
				countChar(actual, 'G') === countChar(entered, 'G') &&
				countChar(actual, 'Y') === countChar(entered, 'Y')
			);
		}
		case 'peaks': {
			for (let i = 0; i < guess.length; i++) {
				const actual =
					candidate[i] === guess[i] ? 'G' : candidate[i] > guess[i] ? 'Y' : 'B';
				if (actual !== entered[i]) return false;
			}
			return true;
		}
		case 'warmle': {
			const distance = state.warmleDistance || 3;
			for (let i = 0; i < guess.length; i++) {
				const diff = Math.abs(candidate.charCodeAt(i) - guess.charCodeAt(i));
				const actual = diff === 0 ? 'G' : diff <= distance ? 'Y' : 'B';
				if (actual !== entered[i]) return false;
			}
			return true;
		}
		case 'spotle': {
			const actual = standardFeedback(guess, candidate);
			for (let i = 0; i < guess.length; i++) {
				if (entered[i] !== 'X' && actual[i] !== entered[i]) return false;
			}
			return true;
		}
		default: {
			const actual = standardFeedback(guess, candidate);
			if (state.game === 'fibble') {
				// Exactly one tile per row lies, so the entered clue differs
				// from the true feedback in exactly one position. (Matches
				// the WASM filter's QA-verified candidate counts.)
				let differences = 0;
				for (let i = 0; i < guess.length; i++) {
					if (actual[i] !== entered[i]) differences++;
				}
				return differences === 1;
			}
			return actual === entered;
		}
	}
}

const FEEDBACK_RANK: Record<string, number> = { B: 0, Y: 1, G: 2 };

/**
 * Words that can actually be the answer: the complete answer bank plus
 * any probable answers missing from it (APP at 3 letters, KABOB/KAZOO at
 * 5). The guess bank is far larger (1,015 vs 570 at 3 letters; 12,973 vs
 * 4,376 at 5) and full of proper-name/obscure junk that games reject as
 * guesses and never use as answers (ONO, ONS). Candidates drawn from it
 * inflated the 3-letter pool to 695 after EEL all-gray and put junk at
 * the top of the suggestion list. Guess-bank words remain available as
 * probes and as a fallback when no answer-bank word fits the feedback
 * (a game whose dictionary differs can still be solved, not dead-ended).
 */
const answerPoolSets = new WeakMap<SolverDataset, Set<string>>();
export function answerPool(dataset: SolverDataset): Set<string> {
	let pool = answerPoolSets.get(dataset);
	if (!pool) {
		pool = new Set([...dataset.completeAnswers, ...dataset.restrictedAnswers]);
		answerPoolSets.set(dataset, pool);
	}
	return pool;
}

/**
 * Xordle candidates. The merged clue is the per-position max (G > Y > B) of
 * the feedback against each of the two hidden words. A word is a possible
 * secret when some partner word exists whose feedback, merged with this
 * word's, reproduces every entered clue exactly. (No disjoint-letters
 * assumption: the QA pair CRANE/SLATE shares A and E and must survive.)
 *
 * Partner search is grouped by coverage mask (which required clue slots a
 * word already satisfies), so this stays fast on the full guess pool.
 */
export function xordleCandidates(
	dataset: SolverDataset,
	turns: SolverTurn[],
	bank: 'restricted' | 'complete'
): { likely: string[]; unlikely: string[] } {
	const likelyPool = bank === 'complete' ? dataset.completeAnswers : dataset.restrictedAnswers;
	const likelySet = new Set(likelyPool);
	// A partner secret must be a plausible answer, whichever bank is shown.
	const partnerPool = dataset.completeAnswers.length
		? dataset.completeAnswers
		: dataset.restrictedAnswers;

	// Slots where the merged clue demands G/Y coverage from at least one word.
	const slots: Array<{ turn: number; index: number; char: string }> = [];
	turns.forEach((turn, turnIndex) => {
		const entered = turn.feedback[0] ?? '';
		for (let i = 0; i < entered.length; i++) {
			if (entered[i] === 'G' || entered[i] === 'Y') {
				slots.push({ turn: turnIndex, index: i, char: entered[i] });
			}
		}
	});

	interface Scored {
		word: string;
		mask: bigint;
	}
	// Words whose own feedback never exceeds the merged clue (a gray tile
	// means the letter is in neither word; a yellow tile forbids green).
	const admissible: Scored[] = [];
	for (const word of answerPool(dataset)) {
		let mask = 0n;
		let ok = true;
		const actuals: string[] = [];
		for (let t = 0; t < turns.length && ok; t++) {
			const entered = turns[t].feedback[0] ?? '';
			const actual = standardFeedback(turns[t].guess, word);
			actuals.push(actual);
			for (let i = 0; i < entered.length; i++) {
				if ((FEEDBACK_RANK[actual[i]] ?? 0) > (FEEDBACK_RANK[entered[i]] ?? 0)) {
					ok = false;
					break;
				}
			}
		}
		if (!ok) continue;
		slots.forEach((slot, slotIndex) => {
			if (actuals[slot.turn][slot.index] === slot.char) mask |= 1n << BigInt(slotIndex);
		});
		admissible.push({ word, mask });
	}

	// Partner candidates grouped by coverage mask.
	const partnerGroups = new Map<bigint, Scored[]>();
	const admissibleByWord = new Map(admissible.map((entry) => [entry.word, entry]));
	for (const word of partnerPool) {
		const entry = admissibleByWord.get(word);
		if (!entry) continue;
		const group = partnerGroups.get(entry.mask) ?? [];
		if (group.length < 24) group.push(entry);
		partnerGroups.set(entry.mask, group);
	}
	const fullMask = slots.length ? (1n << BigInt(slots.length)) - 1n : 0n;

	const likely: string[] = [];
	const unlikely: string[] = [];
	for (const entry of admissible) {
		const needed = fullMask & ~entry.mask;
		let hasPartner = false;
		for (const [mask, group] of partnerGroups) {
			if ((mask & needed) !== needed) continue;
			if (group.some((partner) => partner.word !== entry.word)) {
				hasPartner = true;
				break;
			}
		}
		if (!hasPartner) continue;
		if (likelySet.has(entry.word)) likely.push(entry.word);
		else unlikely.push(entry.word);
	}
	return { likely, unlikely };
}

/** Candidate lists per board for every variant, computed in TypeScript. */
export function filterCandidates(
	state: SolverState
): { likelyAnswers: string[][]; unlikelyAnswers: string[][] } {
	const dataset = state.dataset;
	if (state.game === 'xordle') {
		const { likely, unlikely } = xordleCandidates(dataset, state.turns, state.bank);
		return { likelyAnswers: [likely], unlikelyAnswers: [unlikely] };
	}

	const likelyPool = state.bank === 'complete' ? dataset.completeAnswers : dataset.restrictedAnswers;
	const likelySet = new Set(likelyPool);
	const answers = answerPool(dataset);
	const likelyAnswers: string[][] = [];
	const unlikelyAnswers: string[][] = [];
	for (let board = 0; board < state.boards; board++) {
		const collect = (pool: Iterable<string>) => {
			const likely: string[] = [];
			const unlikely: string[] = [];
			for (const word of pool) {
				const consistent = state.turns.every((turn) =>
					candidateMatchesTurn(state, turn.guess, turn.feedback[board] ?? '', word)
				);
				if (!consistent) continue;
				if (likelySet.has(word)) likely.push(word);
				else unlikely.push(word);
			}
			return { likely, unlikely };
		};
		let { likely, unlikely } = collect(answers);
		if (likely.length + unlikely.length === 0 && state.turns.length > 0) {
			// No answer-bank word fits: this game's dictionary differs from
			// ours (3-letter answer ONS is guess-bank only). Fall back to
			// guess-bank words rather than declaring the board impossible.
			({ likely, unlikely } = collect(dataset.guesses));
		}
		likelyAnswers.push(likely);
		unlikelyAnswers.push(unlikely);
	}
	return { likelyAnswers, unlikelyAnswers };
}

/** Feedback signature a probe would produce against a candidate, per variant. */
function probeSignature(state: SolverState, probe: string, candidate: string): number {
	switch (state.feedbackMode) {
		case 'woodle':
		case 'hardle': {
			let code = feedbackCode(probe, candidate);
			let greens = 0;
			let yellows = 0;
			for (let i = 0; i < probe.length; i++) {
				const digit = code % 3;
				if (digit === 2) greens++;
				else if (digit === 1) yellows++;
				code = Math.floor(code / 3);
			}
			return greens * 16 + yellows;
		}
		case 'peaks': {
			let code = 0;
			for (let i = 0; i < probe.length; i++) {
				code = code * 3 + (candidate[i] === probe[i] ? 2 : candidate[i] > probe[i] ? 1 : 0);
			}
			return code;
		}
		case 'warmle': {
			const distance = state.warmleDistance || 3;
			let code = 0;
			for (let i = 0; i < probe.length; i++) {
				const diff = Math.abs(candidate.charCodeAt(i) - probe.charCodeAt(i));
				code = code * 3 + (diff === 0 ? 2 : diff <= distance ? 1 : 0);
			}
			return code;
		}
		default:
			return feedbackCode(probe, candidate);
	}
}

/** standardFeedback encoded as a base-3 integer, without string allocation. */
const codeCounts = new Int8Array(26);
function feedbackCode(guess: string, secret: string): number {
	const touched: number[] = [];
	let greenMask = 0;
	for (let i = 0; i < guess.length; i++) {
		if (guess[i] === secret[i]) {
			greenMask |= 1 << i;
		} else {
			const code = secret.charCodeAt(i) - 65;
			if (codeCounts[code] === 0) touched.push(code);
			codeCounts[code]++;
		}
	}
	let result = 0;
	for (let i = 0; i < guess.length; i++) {
		let digit = 0;
		if (greenMask & (1 << i)) {
			digit = 2;
		} else {
			const code = guess.charCodeAt(i) - 65;
			if (codeCounts[code] > 0) {
				digit = 1;
				codeCounts[code]--;
			}
		}
		result = result * 3 + digit;
	}
	for (const code of touched) codeCounts[code] = 0;
	return result;
}

/**
 * Hard-mode legality of a proposed guess, per board: every green letter
 * stays in its position and every yellow letter is used again (as many
 * times as it was revealed yellow/green on that board). Solved boards
 * impose no constraint. Only standard tile feedback has hard-mode hints;
 * count/clue variants return all-legal.
 */
export function hardModeBoards(
	state: Pick<SolverState, 'boards' | 'feedbackMode' | 'turns'>,
	word: string
): { legal: number; unsolved: number } {
	if (state.feedbackMode !== 'standard') {
		return { legal: state.boards, unsolved: state.boards };
	}
	let legal = 0;
	let unsolved = 0;
	for (let board = 0; board < state.boards; board++) {
		const solved = state.turns.some((turn) =>
			[...(turn.feedback[board] ?? '')].every((char) => char === 'G')
		);
		if (solved && state.turns.length > 0) continue;
		unsolved++;
		const required = new Map<string, number>();
		let ok = true;
		for (const turn of state.turns) {
			const feedback = turn.feedback[board] ?? '';
			const revealed = new Map<string, number>();
			for (let i = 0; i < feedback.length; i++) {
				if (feedback[i] === 'G') {
					if (word[i] !== turn.guess[i]) ok = false;
					revealed.set(turn.guess[i], (revealed.get(turn.guess[i]) ?? 0) + 1);
				} else if (feedback[i] === 'Y') {
					revealed.set(turn.guess[i], (revealed.get(turn.guess[i]) ?? 0) + 1);
				}
			}
			for (const [letter, count] of revealed) {
				required.set(letter, Math.max(required.get(letter) ?? 0, count));
			}
		}
		if (ok) {
			for (const [letter, count] of required) {
				if (countChar(word, letter) < count) {
					ok = false;
					break;
				}
			}
		}
		if (ok) legal++;
	}
	return { legal, unsolved };
}

/**
 * Rank next guesses by expected remaining candidates (sum of squared bucket
 * sizes / pool size, summed across boards). The probe pool is capped so the
 * total feedback evaluations stay bounded (~450k) however large the candidate
 * pool is; candidate words are always considered before pure probe words.
 */
export function rankSuggestions(
	state: SolverState,
	likelyAnswers: string[][],
	unlikelyAnswers: string[][]
): SolverSuggestion[] {
	const boardPools = likelyAnswers.map((likely, index) =>
		likely.length ? likely : (unlikelyAnswers[index] ?? [])
	);
	const totalCandidates = boardPools.reduce((sum, pool) => sum + pool.length, 0);
	if (totalCandidates === 0) return [];

	const candidateWords = [...new Set(boardPools.flat())];
	// A handful of candidates left: just suggest them, best split first.
	const budget = 450_000;
	const maxProbes = Math.max(24, Math.min(4000, Math.floor(budget / totalCandidates)));

	const candidateSet = new Set(candidateWords);
	const remainingWords = [
		...new Set([...likelyAnswers.flat(), ...unlikelyAnswers.flat()])
	];
	const remainingSet = new Set(remainingWords);
	let probes: string[];
	if (candidateWords.length <= 10) {
		// Nearly solved: suggesting a non-candidate probe (AAHED and friends)
		// helps nobody. Offer the remaining possibilities themselves.
		probes = remainingWords.slice(0, 60);
	} else if (state.hardMode && candidateWords.length <= maxProbes) {
		probes = candidateWords;
	} else {
		// Rank possible probes by letter frequency in the candidate pool so
		// the capped pool keeps the informative words instead of an
		// alphabetical slice. Candidate words get a small bonus so likely
		// answers stay in the pool when scores tie.
		const frequency = new Array(26).fill(0);
		for (const word of candidateWords) {
			for (const char of new Set(word)) frequency[char.charCodeAt(0) - 65]++;
		}
		const pool = state.hardMode ? candidateWords : state.dataset.guesses;
		probes = pool
			.map((word) => ({
				word,
				score:
					[...new Set(word)].reduce(
						(sum, char) => sum + (frequency[char.charCodeAt(0) - 65] ?? 0),
						0
					) + (candidateSet.has(word) ? totalCandidates * 0.01 : 0)
			}))
			.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
			.slice(0, Math.max(maxProbes, Math.min(candidateWords.length, 60)))
			.map((entry) => entry.word);
	}

	const guessed = new Set(state.turns.map((turn) => turn.guess));
	const scored = probes
		.filter((probe) => !guessed.has(probe))
		.map((probe) => {
			let expected = 0;
			for (const pool of boardPools) {
				if (!pool.length) continue;
				const buckets = new Map<number, number>();
				for (const candidate of pool) {
					const signature = probeSignature(state, probe, candidate);
					buckets.set(signature, (buckets.get(signature) ?? 0) + 1);
				}
				let squares = 0;
				for (const size of buckets.values()) squares += size * size;
				expected += squares / pool.length;
			}
			return { word: probe, expected, isCandidate: candidateSet.has(probe), isRemaining: remainingSet.has(probe) };
		})
		.sort(
			(a, b) =>
				a.expected - b.expected ||
				Number(b.isCandidate) - Number(a.isCandidate) ||
				Number(b.isRemaining) - Number(a.isRemaining) ||
				a.word.localeCompare(b.word)
		);

	return scored.slice(0, 10).map((entry) => ({
		word: entry.word,
		average: entry.expected,
		wrong: 0,
		note:
			candidateWords.length <= 10 && entry.isRemaining
				? 'remaining possibility'
				: `≈${entry.expected.toFixed(1)} candidates left on average`
	}));
}

/**
 * Whether the WASM engine may be used as a fallback when the TS engine
 * throws. The WASM solve is synchronous, so it cannot be interrupted once
 * started — the only time-box available is refusing states whose cost is
 * known to be huge. On an empty board it simulates full games for every
 * probe word (~68s at 11 letters, ~22s at 4: the phase-1 bug). With at
 * least one turn entered the candidate pool has collapsed and the
 * simulation is bounded, so fallback is allowed there and only there.
 * Empty-board TS failures surface as a visible error instead of a silent
 * minute-long freeze.
 */
export function shouldUseWasmFallback(state: Pick<SolverState, 'turns'>): boolean {
	return state.turns.length > 0;
}

/** Full TypeScript solve: filtering + ranking, same shape as the WASM reply. */
export function solveInTypeScript(state: SolverState): SolverResponse {
	const { likelyAnswers, unlikelyAnswers } = filterCandidates(state);
	return {
		totalLikely: likelyAnswers.reduce((sum, list) => sum + list.length, 0),
		totalUnlikely: unlikelyAnswers.reduce((sum, list) => sum + list.length, 0),
		suggestions: rankSuggestions(state, likelyAnswers, unlikelyAnswers),
		likelyAnswers,
		unlikelyAnswers,
		boardCount: state.boards
	};
}

/**
 * Clean up a WASM suggestion list for display: sort by the metric shown,
 * drop the placeholder solve rate (every entry identical, e.g. 0.10%), and
 * never mix units inside one list. Returns the unit the list should use.
 */
export function normalizeSuggestions(
	suggestions: SolverSuggestion[]
): { suggestions: SolverSuggestion[]; unit: 'guesses' | 'solve-rate' | 'score' } {
	const seen = new Set<string>();
	const unique = suggestions.filter((suggestion) => {
		if (seen.has(suggestion.word)) return false;
		seen.add(suggestion.word);
		return Number.isFinite(suggestion.average);
	});

	const wrongValues = unique.map((suggestion) => suggestion.wrong ?? 0);
	const allWrong = wrongValues.length > 0 && wrongValues.every((value) => value > 0);
	const placeholder =
		allWrong && Math.max(...wrongValues) - Math.min(...wrongValues) < 1e-9;
	// A real solve rate only when every entry carries one and they differ.
	// Hardle mixed 99.96% solve rate with "guesses" in the same list.
	const unit = allWrong && !placeholder ? 'solve-rate' : 'guesses';

	const sorted = [...unique].sort((a, b) =>
		unit === 'solve-rate'
			? (a.wrong ?? 0) - (b.wrong ?? 0) || a.average - b.average
			: a.average - b.average || a.word.localeCompare(b.word)
	);
	return { suggestions: sorted, unit };
}

/**
 * When the engine offers no suggestion but possibilities remain (Canuckle
 * HABIT case: 0 probable, 2 unlikely, "No guesses available"), suggest the
 * remaining words themselves instead of a dead end.
 */
export function fallbackSuggestions(response: SolverResponse): SolverSuggestion[] {
	if (response.suggestions.length > 0) return response.suggestions;
	const remaining = [
		...response.likelyAnswers.flat(),
		...response.unlikelyAnswers.flat()
	];
	return [...new Set(remaining)].slice(0, 10).map((word) => ({
		word,
		average: 0,
		wrong: 0,
		note: 'remaining possibility'
	}));
}

/** Human explanation when no candidate matches the entered feedback. */
export function zeroCandidateMessage(state: SolverState): string {
	if (state.feedbackMode === 'woodle' || state.feedbackMode === 'hardle') {
		const [exactLabel, misplacedLabel] =
			state.feedbackMode === 'hardle'
				? ['correct-spot', 'wrong-spot']
				: ['exact', 'misplaced'];
		const impossible = state.turns.some((turn) => {
			const entered = turn.feedback[0] ?? '';
			return countChar(entered, 'G') + countChar(entered, 'Y') > state.wordLength;
		});
		if (impossible) {
			return `Those counts cannot happen: ${exactLabel} + ${misplacedLabel} cannot exceed ${state.wordLength} for a ${state.wordLength}-letter word. Lower one of the counts and calculate again.`;
		}
		return `No word matches those ${exactLabel}/${misplacedLabel} counts. Check each count against the game — ${exactLabel} means right letter in the right place, ${misplacedLabel} means right letter in the wrong place — then calculate again.`;
	}
	if (state.game === 'xordle') {
		return 'No pair of hidden words can produce that merged clue. Check the tile colours: green means the letter is in the right place in at least one word, yellow means it is in one word in a different place, and gray means it is in neither word.';
	}
	return 'No word matches that feedback. Check the tile colours against the game (one wrong colour eliminates the answer), or remove the last guess and try again.';
}
