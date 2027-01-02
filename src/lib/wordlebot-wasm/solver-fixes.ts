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

/**
 * Settings restored from localStorage on page load. Saved TURNS are
 * deliberately ignored (loop-4): restoring them meant /wordle-solver
 * opened pre-populated with a previous session's CRANE rows (539
 * possibilities) and Canuckle with one CRANE row, so every visit had to
 * start with Reset. The default board is always empty; only settings
 * (bank, hard mode, max guesses, Warmle distance) carry over.
 */
export function parseSavedSolverSettings(raw: string | null): {
	bank?: 'complete';
	hardMode?: boolean;
	maxGuesses?: number;
	warmleDistance?: number;
} {
	try {
		const parsed = JSON.parse(raw ?? '{}') as Partial<SolverState>;
		return {
			bank: parsed.bank === 'complete' ? 'complete' : undefined,
			hardMode: typeof parsed.hardMode === 'boolean' ? parsed.hardMode : undefined,
			maxGuesses:
				typeof parsed.maxGuesses === 'number' &&
				parsed.maxGuesses >= 3 &&
				parsed.maxGuesses <= 21
					? parsed.maxGuesses
					: undefined,
			warmleDistance: [1, 2, 3].includes(parsed.warmleDistance as number)
				? parsed.warmleDistance
				: undefined
		};
	} catch {
		return {};
	}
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
		// Degenerate complete bank (Canuckle: completeAnswers is the whole
		// 13,012-word guess bank, restricted/official only 1,706): treating
		// it as the answer pool gave 1,388 possibilities after MOOSE and
		// obscure top suggestions (LEEAR/BRENS) with only the 0.02 penalty.
		// When the complete bank prunes nothing, the curated/official bank
		// is the answer pool; guess-bank words still arrive via the
		// small-pool fallback in filterCandidates.
		const degenerate =
			dataset.guesses.length > 0 &&
			dataset.completeAnswers.length >= dataset.guesses.length * 0.9 &&
			dataset.restrictedAnswers.length < dataset.completeAnswers.length * 0.5;
		pool = degenerate
			? new Set([...dataset.restrictedAnswers, ...(dataset.officialAnswers ?? [])])
			: new Set([...dataset.completeAnswers, ...dataset.restrictedAnswers]);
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

	// A merged all-green row means that guess IS one secret. From then on
	// the only possibilities are its exact partners: words whose merged
	// feedback with the found word reproduces every clue. Without this,
	// APPLY (partner-compatible with some other word, not with the found
	// APPLE) was suggested after APPLE was found on 2027-01-02, burning
	// the guess JUICE needed.
	const foundWords = turns
		.filter((turn) => {
			const entered = turn.feedback[0] ?? '';
			return entered.length > 0 && [...entered].every((char) => char === 'G');
		})
		.map((turn) => turn.guess);
	const mergedMatches = (a: string, b: string) =>
		turns.every((turn) => {
			const entered = turn.feedback[0] ?? '';
			const fa = standardFeedback(turn.guess, a);
			const fb = standardFeedback(turn.guess, b);
			for (let i = 0; i < entered.length; i++) {
				const merged =
					(FEEDBACK_RANK[fa[i]] ?? 0) >= (FEEDBACK_RANK[fb[i]] ?? 0) ? fa[i] : fb[i];
				if (merged !== entered[i]) return false;
			}
			return true;
		});

	const likely: string[] = [];
	const unlikely: string[] = [];
	for (const entry of admissible) {
		if (foundWords.length > 0) {
			if (foundWords.includes(entry.word)) continue;
			if (!foundWords.every((found) => mergedMatches(found, entry.word))) continue;
		}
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
		if (state.turns.length > 0 && state.boards === 1 && likely.length + unlikely.length <= 15) {
			// Anticipatory fallback (loop-3): when the answer tier is small,
			// also list guess-bank-only words that fit, provided the whole
			// consistent set is small (<= 15). The reported 3-letter game
			// declared 2 possibilities (COL/OWL), then COL .GG exhausted
			// the answer bank and the pool GREW to 4 (DOL/MOL/POL/SOL).
			// Listing the fallback tier as soon as it is small makes the
			// declared pool shrink monotonically from there (8 -> 4 in
			// that replay) instead of expanding mid-game. Ranking still
			// uses the answer tier while it is non-empty (rankSuggestions),
			// so the extra unlikely words do not pollute suggestions.
			// Answer tier empty always falls back, however large, rather
			// than declaring the board impossible (ONS/SOL answers).
			const fallback = collect(dataset.guesses);
			if (
				likely.length + unlikely.length === 0 ||
				fallback.likely.length + fallback.unlikely.length <= 15
			) {
				likely = [...new Set([...likely, ...fallback.likely])];
				unlikely = [...new Set([...unlikely, ...fallback.unlikely])];
			}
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

const restrictedSets = new WeakMap<SolverDataset, Set<string>>();
function restrictedSet(dataset: SolverDataset): Set<string> {
	let set = restrictedSets.get(dataset);
	if (!set) {
		set = new Set(dataset.restrictedAnswers);
		restrictedSets.set(dataset, set);
	}
	return set;
}

/**
 * Rank next guesses by total information across unsolved boards.
 *
 * Score (lower is better) = -(summed feedback entropy in bits over every
 * unsolved board) - 0.5 * (probability this guess solves a board) +
 * common-word penalty. Entropy summed across boards values a probe that
 * splits several boards at once; the old expected-remaining metric
 * undervalued that and multi-board games were won on the last guess
 * (Quordle 9/9, Octordle 13/13 in the Jan 1 win-loop). Simulation
 * (100 seeded games/board count, EERIE opening, answers from the probable
 * bank) is reported in reports/fixes-wordle-winloop.md.
 *
 * Common-word penalty (bits): probable answers 0, other answer-bank
 * words 0.02, guess-bank-only words 0.06 — obscure probes (VIBEX, ROTCH,
 * AVIZE, CEORLISH) must earn their place with clearly more information,
 * and suggestions stay plausible guesses in the original game. At 3
 * letters the penalty is 0.18/0.28: the probable bank is only 72 common
 * words and dictionary mismatch is worst there (DAN was rejected by the
 * original twice on camera; AND ranks first and DAN sinks down the list.
 * Simulation: 0.18 keeps the 72/72 restricted and 400/569 complete win
 * rates of 0.10, while 0.25 dropped complete-bank wins to 378/569).
 *
 * Tight endgame (unsolved boards >= guesses left - 1): a probe that
 * cannot solve a board can lose the game outright, so solve probability
 * dominates: score = -3 * solveProb - 0.3 * entropy + penalty.
 *
 * Hard mode: probes are restricted to guesses legal on every unsolved
 * board (hardModeBoards) when any exist; if none exist the remaining
 * candidates are offered and labelled, never an empty list.
 *
 * The probe pool is capped so total feedback evaluations stay bounded
 * (~450k) however large the candidate pool is; measured calculate time
 * stays well under 1s (see report).
 */
export function rankSuggestions(
	state: SolverState,
	likelyAnswers: string[][],
	unlikelyAnswers: string[][]
): SolverSuggestion[] {
	// Ranking pool per board: probable answers if any, else the
	// answer-bank unlikely tier. Guess-bank-only words merged into the
	// unlikely list by the anticipatory fallback are declared
	// possibilities, not ranking candidates, while an answer-bank word
	// still fits — including them changed PAW-family suggestions for the
	// worse in simulation. Only when the answer tier is empty does the
	// fallback tier become the ranking pool.
	const answerTier = answerPool(state.dataset);
	const boardPools = likelyAnswers.map((likely, index) => {
		if (likely.length) return likely;
		const unlikely = unlikelyAnswers[index] ?? [];
		const answerUnlikely = unlikely.filter((word) => answerTier.has(word));
		return answerUnlikely.length ? answerUnlikely : unlikely;
	});
	const totalCandidates = boardPools.reduce((sum, pool) => sum + pool.length, 0);
	if (totalCandidates === 0) return [];

	const candidateWords = [...new Set(boardPools.flat())];
	// Remaining words for the small-pool branch: answer-tier words, plus
	// fallback words only on boards whose answer tier is empty.
	const remainingAnswerTier = [
		...new Set(
			likelyAnswers.flatMap((likely, index) => {
				const unlikely = unlikelyAnswers[index] ?? [];
				const answerUnlikely = unlikely.filter((word) => answerTier.has(word));
				return likely.length || answerUnlikely.length
					? [...likely, ...answerUnlikely]
					: unlikely;
			})
		)
	];
	const budget = 450_000;
	const maxProbes = Math.max(24, Math.min(8000, Math.floor(budget / totalCandidates)));

	const candidateSet = new Set(candidateWords);
	const remainingWords = remainingAnswerTier;
	const remainingSet = new Set(remainingWords);
	const guessed = new Set(state.turns.map((turn) => turn.guess));

	// Boards already solved carry no information and no hard-mode hints.
	const solvedBoards = boardPools.map((pool, board) =>
		state.turns.some((turn) => {
			const feedback = turn.feedback[board] ?? '';
			return feedback.length > 0 && [...feedback].every((char) => char === 'G');
		})
	);
	const unsolvedBoards = solvedBoards.filter((solved) => !solved).length;
	const guessesLeft = state.maxGuesses - state.turns.length;
	// Tight endgame, unless a board's pool is larger than the guesses
	// left: then guessing family members one by one cannot guarantee a
	// win and a distinguishing probe (one that splits the family by its
	// varying letter) is worth more than solve probability. Simulation
	// (3-letter, EEL opening): small-pool probes + this exception took
	// restricted-bank wins 70/72 -> 72/72 and complete-bank 375/569 ->
	// 400/569; PAW and the -OL family stop burning guesses one by one.
	const familyEndgame = boardPools.some(
		(pool, board) => !solvedBoards[board] && pool.length > Math.max(guessesLeft, 0)
	);
	const tightEndgame =
		state.turns.length > 0 && unsolvedBoards >= guessesLeft - 1 && !familyEndgame;

	let hardFallback = false;
	const legalProbes = (pool: string[]) => {
		if (!state.hardMode) return pool;
		const legal = pool.filter((word) => {
			const { legal, unsolved } = hardModeBoards(state, word);
			return legal === unsolved;
		});
		if (legal.length > 0) return legal;
		hardFallback = true;
		return pool;
	};

	let probes: string[];
	if (candidateWords.length <= 10) {
		// Nearly solved: remaining possibilities plus answer-bank probes.
		// A probe only outranks a candidate when it splits the pool
		// genuinely better (entropy + solve-probability scoring): with
		// 1-2 candidates left a candidate always wins, but a 4-word
		// family (DOL/MOL/POL/SOL) is split by a distinguishing-letter
		// probe instead of guessing members one by one and losing.
		// Single-board only: on multi-board games the other boards'
		// candidates already act as family probes, and unrestricted
		// probes displaced FITCH with HEFTY in the Jan 2 Quordle replay.
		// With 1-2 candidates a candidate always outranks a probe, so
		// probes would only pad the list with junk (ABACK after JUICE).
		// Declared possibilities include guess-bank fallback words the
		// ranking pool excludes (CORMS in the CORPS line): they are
		// listed as possibilities, so they must be suggestible too.
		const declaredWords = [
			...new Set([...likelyAnswers.flat(), ...unlikelyAnswers.flat()])
		];
		probes = legalProbes(
			state.boards === 1 && candidateWords.length >= 3
				? [...new Set([...remainingWords, ...declaredWords, ...answerTier])]
				: [...new Set([...remainingWords, ...declaredWords])].slice(0, 60)
		);
	} else {
		// Rank possible probes by letter frequency in the candidate pool so
		// the capped pool keeps the informative words instead of an
		// alphabetical slice. Candidate words get a small bonus so likely
		// answers stay in the pool when scores tie.
		const frequency = new Array(26).fill(0);
		for (const word of candidateWords) {
			for (const char of new Set(word)) frequency[char.charCodeAt(0) - 65]++;
		}
		// Probes come from the answer bank, not the full guess bank:
		// guess-bank-only probes (VIBEX/ROTCH/AVIZE/CEORLISH) are obscure,
		// sometimes rejected by the original, and simulation showed they
		// do not even pay for themselves (Quordle avg 7.65 -> 7.55 and
		// wins 97 -> 100/100 with answer-bank probes; Dordle 5.23 -> 5.29,
		// Octordle 11.81 -> 11.80). Every suggestion is a plausible answer.
		const pool = legalProbes([...answerPool(state.dataset)]);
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

	const probable = restrictedSet(state.dataset);
	const answers = answerPool(state.dataset);

	// Xordle merged-clue endgame (loop-3): the secret is a PAIR, so score
	// probes by the entropy of the MERGED feedback over candidate pairs,
	// not by single-word feedback. Single-word scoring is A-family-heavy
	// (many candidates share A/E patterns) and ranked JUICE below
	// ALIKE/AGILE/APPLY on 2027-01-02. Pair scoring values a probe that
	// separates pairs, and solve probability is the fraction of pairs
	// containing the probe. Bounded: pool <= 90 (<= 4,005 pairs), probes
	// capped by the same frequency ordering as the generic branch.
	if (state.game === 'xordle' && candidateWords.length >= 2 && candidateWords.length <= 90) {
		const pairPool = candidateWords;
		const pairs: Array<[string, string]> = [];
		for (let i = 0; i < pairPool.length; i++) {
			for (let j = i + 1; j < pairPool.length; j++) pairs.push([pairPool[i], pairPool[j]]);
		}
		if (pairs.length > 0) {
			const frequency = new Array(26).fill(0);
			for (const word of pairPool) {
				for (const char of new Set(word)) frequency[char.charCodeAt(0) - 65]++;
			}
			const probePool = [...new Set([...pairPool, ...answers])]
				.map((word) => ({
					word,
					score: [...new Set(word)].reduce(
						(sum, char) => sum + (frequency[char.charCodeAt(0) - 65] ?? 0),
						0
					)
				}))
				.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
				.slice(0, 160)
				.map((entry) => entry.word)
				.filter((word) => !guessed.has(word));
			const pairScored = probePool
				.map((probe) => {
					const buckets = new Map<number, number>();
					let containing = 0;
					for (const [a, b] of pairs) {
						if (probe === a || probe === b) containing++;
						const ca = feedbackCode(probe, a);
						const cb = feedbackCode(probe, b);
						// Merged signature: per-position max digit (B<Y<G).
						let merged = 0;
						let da = ca;
						let db = cb;
						const digits: number[] = [];
						for (let i = 0; i < probe.length; i++) {
							digits.push(Math.max(da % 3, db % 3));
							da = Math.floor(da / 3);
							db = Math.floor(db / 3);
						}
						for (let i = digits.length - 1; i >= 0; i--) merged = merged * 3 + digits[i];
						buckets.set(merged, (buckets.get(merged) ?? 0) + 1);
					}
					let entropy = 0;
					let squares = 0;
					for (const size of buckets.values()) {
						const p = size / pairs.length;
						entropy -= p * Math.log2(p);
						squares += size * size;
					}
					const penalty = probable.has(probe) ? 0 : answers.has(probe) ? 0.02 : 0.06;
					const score = -entropy - 0.5 * (containing / pairs.length) + penalty;
					return { word: probe, expected: squares / pairs.length, score };
				})
				.sort((a, b) => a.score - b.score || a.word.localeCompare(b.word));
			return pairScored.slice(0, 10).map((entry) => ({
				word: entry.word,
				average: entry.expected,
				wrong: 0,
				// Displayed metric is the ranking score itself (loop-4):
				// the old "pairs left" number was not the sort key, so the
				// list read as unsorted. Probes are labelled as probes.
				note:
					(pairPool.includes(entry.word)
						? 'possible answer'
						: 'probe — not a possible answer') +
					` · ${Math.max(0, -entry.score).toFixed(2)} information score`
			}));
		}
	}
	const poolSets = boardPools.map((pool) => new Set(pool));
	const commonPenalty = (word: string) => {
		if (probable.has(word)) return 0;
		if (state.wordLength === 3) return answers.has(word) ? 0.18 : 0.28;
		return answers.has(word) ? 0.02 : 0.06;
	};

	const declaredPossibilities =
		state.boards === 1
			? new Set([...(likelyAnswers[0] ?? []), ...(unlikelyAnswers[0] ?? [])]).size
			: 0;
	const declaredSet = new Set([
		...likelyAnswers.flat(),
		...unlikelyAnswers.flat()
	]);
	const candidateTier =
		state.boards === 1 &&
		state.turns.length > 0 &&
		declaredPossibilities > 0 &&
		declaredPossibilities <= 8 &&
		guessesLeft >= declaredPossibilities;

	const scored = probes
		.filter((probe) => !guessed.has(probe))
		.map((probe) => {
			let expected = 0;
			let entropy = 0;
			let solveProb = 0;
			boardPools.forEach((pool, board) => {
				if (!pool.length || solvedBoards[board]) return;
				const buckets = new Map<number, number>();
				for (const candidate of pool) {
					const signature = probeSignature(state, probe, candidate);
					buckets.set(signature, (buckets.get(signature) ?? 0) + 1);
				}
				let squares = 0;
				for (const size of buckets.values()) {
					squares += size * size;
					const p = size / pool.length;
					entropy -= p * Math.log2(p);
				}
				expected += squares / pool.length;
				if (poolSets[board].has(probe)) solveProb += 1 / pool.length;
			});
			const penalty = commonPenalty(probe);
			const isPossible =
				candidateSet.has(probe) ||
				remainingSet.has(probe) ||
				declaredSet.has(probe);
			// Candidate tie-break (loop-4, single board): a possible answer
			// within epsilon of a probe wins, because it can also end the
			// game. 0.05 bits is a tie-break, not a ranking change.
			const candidateBonus = state.boards === 1 && isPossible ? 0.05 : 0;
			const score =
				(tightEndgame
					? -3 * solveProb - 0.3 * entropy + penalty
					: -entropy - 0.5 * solveProb + penalty) - candidateBonus;
			return {
				word: probe,
				expected,
				score,
				isCandidate: candidateSet.has(probe),
				isRemaining: remainingSet.has(probe),
				isPossible
			};
		})
		.sort(
			(a, b) =>
				// Possible-answer tier (loop-4): single board, few declared
				// possibilities left, and enough guesses to play them one by
				// one. Then a probe can only burn a guess the answer might
				// have used (CORPS line: ADAPT outranked every COR?S word
				// alphabetically on a perfect split). Candidates first,
				// probes after, each tier sorted by information score.
				// When guesses left < possibilities, a distinguishing probe
				// may be the only way to guarantee the win, so pure score
				// order stands (family endgame) and probes are labelled.
				(candidateTier
					? Number(b.isPossible) - Number(a.isPossible)
					: 0) ||
				a.score - b.score ||
				Number(b.isCandidate) - Number(a.isCandidate) ||
				Number(b.isRemaining) - Number(a.isRemaining) ||
				a.word.localeCompare(b.word)
		);

	return scored.slice(0, 10).map((entry) => ({
		word: entry.word,
		average: entry.expected,
		wrong: 0,
		// The displayed metric IS the ranking score (loop-4): the old
		// "candidates left on average" was expected-remaining while the
		// sort key was entropy, so lists read as unsorted (Canuckle
		// TEARS above RAISE despite a worse displayed number). Within
		// each labelled tier the information score now descends exactly.
		note:
			(entry.isPossible ? 'possible answer' : 'probe — not a possible answer') +
			// Always show the score when anyone in the list has one
			// (loop-5): a guess-bank-only candidate like CORMS has zero
			// entropy over the complete-bank pool, so its ranking score
			// is slightly positive and the old `score < 0` gate hid its
			// score while CORDS/CORKS/CORPS showed 1.11. Clamp at 0.00
			// (it genuinely carries no information about the pool).
			(totalCandidates > 2
				? ` · ${Math.max(0, -entry.score).toFixed(2)} information score`
				: '') +
			(hardFallback ? ' · no hard-mode-legal guess exists' : '')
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
	const suggestions = rankSuggestions(state, likelyAnswers, unlikelyAnswers);
	// Classification promotion (loop-4): when no most-likely answer fits
	// and only a few other-possible words remain, those words ARE the
	// possible answers by elimination — presenting the sole survivor as
	// "0 probable, 1 unlikely" (CORPS, 2027-01-02) told the player the
	// answer was unlikely when it was the only word left. Promote the
	// small remainder for presentation; ranking above already used the
	// unpromoted tiers, so suggestion order is unchanged. A large
	// remainder stays "other possible": the feedback eliminated the
	// curated bank, it did not make dozens of obscure words probable.
	const presentedLikely = likelyAnswers.map((likely, index) => {
		const unlikely = unlikelyAnswers[index] ?? [];
		return likely.length === 0 && unlikely.length > 0 && unlikely.length <= 8
			? unlikely
			: likely;
	});
	const presentedUnlikely = unlikelyAnswers.map((unlikely, index) =>
		presentedLikely[index] === unlikely ? [] : unlikely
	);
	return {
		totalLikely: presentedLikely.reduce((sum, list) => sum + list.length, 0),
		totalUnlikely: presentedUnlikely.reduce((sum, list) => sum + list.length, 0),
		suggestions,
		likelyAnswers: presentedLikely,
		unlikelyAnswers: presentedUnlikely,
		boardCount: state.boards
	};
}

/**
 * Clean up a WASM suggestion list for display: sort by the metric shown,
 * drop the placeholder solve rate (every entry identical, e.g. 0.10%), and
 * never mix units inside one list. Returns the unit the list should use.
 */
/**
 * Order suggestions for display by engine. The TypeScript engine's list
 * is already ranked by its full score (entropy + solve probability +
 * common-word penalty); re-sorting it by the displayed expected-remaining
 * metric alone undid the penalty — DAN (6.6 expected, rejected by the
 * original) outranked AND (6.8) on camera, and LEEAR/JUICE ordering
 * suffered the same way. Only WASM lists, which arrive unsorted with
 * placeholder metrics, get normalizeSuggestions.
 */
export function orderSuggestionsForDisplay(
	suggestions: SolverSuggestion[],
	engine: 'typescript' | 'wasm'
): { suggestions: SolverSuggestion[]; unit: 'guesses' | 'solve-rate' | 'score' } {
	if (engine === 'typescript') {
		const seen = new Set<string>();
		return {
			suggestions: suggestions.filter((suggestion) => {
				if (seen.has(suggestion.word)) return false;
				seen.add(suggestion.word);
				return Number.isFinite(suggestion.average);
			}),
			unit: 'guesses'
		};
	}
	return normalizeSuggestions(suggestions);
}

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
		note: 'possible answer'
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
