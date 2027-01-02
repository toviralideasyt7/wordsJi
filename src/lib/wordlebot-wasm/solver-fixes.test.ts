import { describe, expect, it } from 'vitest';
import {
	answerPool,
	candidateMatchesTurn,
	filterCandidates,
	hardModeBoards,
	rankSuggestions,
	fallbackSuggestions,
	isAllowedGuess,
	normalizeSuggestions,
	parseSavedSolverSettings,
	orderSuggestionsForDisplay,
	shouldUseWasmFallback,
	solveInTypeScript,
	standardFeedback,
	xordleCandidates,
	zeroCandidateMessage
} from './solver-fixes';
import type { SolverDataset, SolverState } from './types';

const dataset: SolverDataset = {
	length: 5,
	guesses: [
		'AUDIO',
		'CRANE',
		'SLATE',
		'HABIT',
		'HADST',
		'PLANT',
		'HAPPY',
		'BRAKE',
		'TRACE',
		'ROATE',
		'RAISE',
		'QZXQZ'
	],
	restrictedAnswers: ['CRANE', 'SLATE', 'HABIT', 'TRACE'],
	completeAnswers: ['CRANE', 'SLATE', 'HABIT', 'TRACE', 'PLANT'],
	easyRankings: {}
};

function state(partial: Partial<SolverState>): SolverState {
	return {
		game: 'wordle',
		gameName: 'Wordle',
		boards: 1,
		wordLength: 5,
		feedbackMode: 'standard',
		description: '',
		dataset,
		bank: 'restricted',
		hardMode: false,
		maxGuesses: 9,
		warmleDistance: 3,
		turns: [],
		...partial
	};
}

describe('standardFeedback', () => {
	it('is duplicate-aware', () => {
		expect(standardFeedback('LLAMA', 'LYRIC')).toBe('GBBBB');
		expect(standardFeedback('HAPPY', 'HABIT')).toBe('GGBBB');
		expect(standardFeedback('AUDIO', 'CRANE')).toBe('YBBBB');
	});
});

describe('xordle filtering (QA FAIL: AUDIO Y.... vs CRANE/SLATE gave 0)', () => {
	it('offers starting guesses and candidates on an empty board', () => {
		const response = solveInTypeScript(
			state({ game: 'xordle', feedbackMode: 'xordle' })
		);
		expect(response.totalLikely).toBeGreaterThan(0);
		expect(response.suggestions.length).toBeGreaterThan(0);
	});

	it('keeps both hidden words after merged feedback', () => {
		const { likely } = xordleCandidates(
			dataset,
			[{ guess: 'AUDIO', feedback: ['YBBBB'] }],
			'restricted'
		);
		expect(likely).toContain('CRANE');
		expect(likely).toContain('SLATE');
		expect(likely).not.toContain('AUDIO');
	});

	it('after a green row for one word, possibilities are its exact partners (loop-3)', () => {
		const { likely } = xordleCandidates(
			dataset,
			[
				{ guess: 'AUDIO', feedback: ['YBBBB'] },
				{ guess: 'CRANE', feedback: ['GGGGG'] }
			],
			'restricted'
		);
		// CRANE is found, so it leaves the possibilities; SLATE/TRACE are
		// the partners that reproduce the merged clue with it.
		expect(likely).not.toContain('CRANE');
		expect(likely).toContain('SLATE');
	});
});

describe('canuckle unlikely-bank dead end (QA: HABIT, "No guesses available")', () => {
	it('suggests the remaining words', () => {
		const response = solveInTypeScript(
			state({
				game: 'canuckle',
				turns: [
					{ guess: 'PLANT', feedback: ['BBYBG'] },
					{ guess: 'HAPPY', feedback: ['GGBBB'] }
				]
			})
		);
		expect(response.likelyAnswers[0]).toContain('HABIT');
		expect(response.suggestions.map((suggestion) => suggestion.word)).toContain('HABIT');
		expect(response.suggestions[0].note).toContain('possible answer');
	});

	it('fallbackSuggestions uses unlikely answers when probable is empty', () => {
		const suggestions = fallbackSuggestions({
			totalLikely: 0,
			totalUnlikely: 2,
			suggestions: [],
			likelyAnswers: [[]],
			unlikelyAnswers: [['HABIT', 'HADST']],
			boardCount: 1
		});
		expect(suggestions.map((suggestion) => suggestion.word)).toEqual(['HABIT', 'HADST']);
	});
});

describe('normalizeSuggestions', () => {
	it('sorts by the displayed metric', () => {
		const { suggestions, unit } = normalizeSuggestions([
			{ word: 'TRACE', average: 4.597, wrong: 0 },
			{ word: 'SALET', average: 4.585, wrong: 0 },
			{ word: 'SLATE', average: 4.588, wrong: 0 }
		]);
		expect(unit).toBe('guesses');
		expect(suggestions.map((suggestion) => suggestion.word)).toEqual([
			'SALET',
			'SLATE',
			'TRACE'
		]);
	});

	it('drops the identical 0.10% placeholder solve rate', () => {
		const { unit } = normalizeSuggestions([
			{ word: 'ROATE', average: 3.1, wrong: 0.999 },
			{ word: 'RAISE', average: 3.2, wrong: 0.999 }
		]);
		expect(unit).toBe('guesses');
	});

	it('never mixes units in one list (Hardle)', () => {
		const { unit } = normalizeSuggestions([
			{ word: 'ROATE', average: 3.782, wrong: 0 },
			{ word: 'ARIEL', average: 3.9, wrong: 0.0004 }
		]);
		expect(unit).toBe('guesses');
	});
});

describe('zeroCandidateMessage', () => {
	it('explains impossible Woodle counts', () => {
		const message = zeroCandidateMessage(
			state({
				game: 'woodle',
				feedbackMode: 'woodle',
				turns: [{ guess: 'SLATE', feedback: ['GGGGG'] }]
			})
		);
		expect(message).toContain('No word matches');
		const impossible = zeroCandidateMessage(
			state({
				game: 'woodle',
				feedbackMode: 'woodle',
				wordLength: 5,
				turns: [{ guess: 'SLATE', feedback: ['GGGGGYYYYY'] }]
			})
		);
		expect(impossible).toContain('cannot exceed 5');
	});
});

describe('shouldUseWasmFallback', () => {
	it('refuses the empty board (unbounded 22-68s WASM simulation)', () => {
		expect(shouldUseWasmFallback({ turns: [] })).toBe(false);
	});

	it('allows fallback once a turn has collapsed the candidate pool', () => {
		expect(
			shouldUseWasmFallback({ turns: [{ guess: 'CRANE', feedback: ['BBBBB'] }] as never })
		).toBe(true);
	});
});

describe('hardle count feedback (win-loop: solver asked for tile colours Hardle never shows)', () => {
	const hardle = { game: 'hardle' as const, feedbackMode: 'hardle' as const, warmleDistance: 3 };

	it('matches on correct-spot / wrong-spot counts, not positions', () => {
		// Jan 1 Hardle: GOONS scored correct 1, wrong-spot 1 against TOUGH
		// (O exact, G misplaced). Encoded as one G + one Y, any order.
		expect(candidateMatchesTurn(hardle, 'GOONS', 'GYBBB', 'TOUGH')).toBe(true);
		expect(candidateMatchesTurn(hardle, 'GOONS', 'YGBBB', 'TOUGH')).toBe(true);
		// Swapped counts (correct 1 is not wrong-spot 1) must not match:
		// the old swapped-colour reading accepted these.
		expect(candidateMatchesTurn(hardle, 'GOONS', 'GGBBB', 'TOUGH')).toBe(false);
		expect(candidateMatchesTurn(hardle, 'GOONS', 'YYBBB', 'TOUGH')).toBe(false);
	});

	it('is duplicate-aware: repeated letters count only as often as the answer holds them', () => {
		// EERIE vs TOUGH shares no letters at all.
		expect(candidateMatchesTurn(hardle, 'EERIE', 'BBBBB', 'TOUGH')).toBe(true);
		// LLAMA vs LYRIC: one exact L, the other Ls earn nothing.
		expect(candidateMatchesTurn(hardle, 'LLAMA', 'GBBBB', 'LYRIC')).toBe(true);
		expect(candidateMatchesTurn(hardle, 'LLAMA', 'GYBBB', 'LYRIC')).toBe(false);
	});

	it('keeps the Jan 1 answer through the full count sequence', () => {
		const turns: Array<[string, string]> = [
			['EERIE', 'BBBBB'], // correct 0, wrong-spot 0
			['SALTY', 'YBBBB'], // correct 0, wrong-spot 1
			['LOUND', 'GGBBB'], // correct 2, wrong-spot 0
			['AGUNA', 'GYBBB'], // correct 1, wrong-spot 1
			['GOONS', 'GYBBB'] // correct 1, wrong-spot 1
		];
		for (const [guess, feedback] of turns) {
			expect(candidateMatchesTurn(hardle, guess, feedback, 'TOUGH')).toBe(true);
		}
		const response = solveInTypeScript(
			state({
				game: 'hardle',
				feedbackMode: 'hardle',
				dataset: {
					...dataset,
					guesses: [...dataset.guesses, 'TOUGH', 'GOONS', 'LOUND'],
					restrictedAnswers: [...dataset.restrictedAnswers, 'TOUGH']
				},
				turns: turns.map(([guess, feedback]) => ({ guess, feedback: [feedback] }))
			})
		);
		expect(response.likelyAnswers[0]).toEqual(['TOUGH']);
		expect(response.suggestions[0]?.word).toBe('TOUGH');
	});

	it('explains impossible Hardle counts in Hardle wording', () => {
		const message = zeroCandidateMessage(
			state({
				game: 'hardle',
				feedbackMode: 'hardle',
				turns: [{ guess: 'SLATE', feedback: ['GGGGGYYYYY'] }]
			})
		);
		expect(message).toContain('correct-spot + wrong-spot cannot exceed 5');
	});
});

describe('clue-row acceptance + thirdle validation (win-loop majors 2-3)', () => {
	it('accepts an arbitrary clue row first in clue games (Warmle UYVLM)', () => {
		for (const game of ['warmle', 'fibble', 'xordle', 'hardle']) {
			expect(isAllowedGuess(game, dataset, 'UYVLM', 0)).toBe(true);
		}
	});

	it('still bank-validates the player\'s own later guesses in clue games', () => {
		expect(isAllowedGuess('warmle', dataset, 'UYVLM', 1)).toBe(false);
		expect(isAllowedGuess('warmle', dataset, 'CRANE', 1)).toBe(true);
	});

	it('does not accept nonsense first rows in non-clue games', () => {
		expect(isAllowedGuess('wordle', dataset, 'UYVLM', 0)).toBe(false);
		expect(isAllowedGuess('quordle', dataset, 'UYVLM', 0)).toBe(false);
	});

	it('rejects nonsense in thirdle like every other solver (QZX was accepted)', () => {
		const len3: SolverDataset = {
			length: 3,
			guesses: ['CAB', 'DAN', 'EEL'],
			restrictedAnswers: ['CAB'],
			completeAnswers: ['CAB', 'DAN'],
			easyRankings: {}
		};
		expect(isAllowedGuess('thirdle', len3, 'QZX', 0)).toBe(false);
		expect(isAllowedGuess('thirdle', len3, 'CAB', 0)).toBe(true);
	});

	it('filters correctly from a random-letter Warmle clue row', () => {
		// Day 1737: clue UYVLM ....Y, answer FREAK (K is within 3 of M).
		const response = solveInTypeScript(
			state({
				game: 'warmle',
				feedbackMode: 'warmle',
				dataset: {
					...dataset,
					guesses: [...dataset.guesses, 'FREAK'],
					restrictedAnswers: [...dataset.restrictedAnswers, 'FREAK']
				},
				turns: [{ guess: 'UYVLM', feedback: ['BBBBY'] }]
			})
		);
		expect(response.likelyAnswers[0]).toContain('FREAK');
	});
});

describe('candidate pool is the answer bank, not the guess bank (win-loop major 4)', () => {
	// Miniature of the real 3-letter tiers: DAN is answer-bank, ONO/ONS are
	// guess-bank only (the original rejected ONO; ONS was its answer).
	const len3: SolverDataset = {
		length: 3,
		guesses: ['AND', 'CAB', 'DAN', 'EEL', 'ONO', 'ONS', 'QZX'],
		restrictedAnswers: ['AND', 'CAB'],
		completeAnswers: ['AND', 'CAB', 'DAN'],
		easyRankings: {}
	};
	const len3State = (turns: SolverState['turns']) =>
		state({ game: 'thirdle', wordLength: 3, dataset: len3, turns });

	it('excludes guess-bank junk from possibilities', () => {
		const { likelyAnswers, unlikelyAnswers } = filterCandidates(
			len3State([{ guess: 'EEL', feedback: ['BBB'] }])
		);
		expect(likelyAnswers[0]).toEqual(['AND', 'CAB']);
		// Loop-3 anticipatory fallback: this fixture's whole consistent
		// set is tiny (<= 15), so guess-bank words are declared in the
		// unlikely tier up front instead of expanding the pool later.
		// At real pool sizes (390 after EEL) nothing merges.
		expect(unlikelyAnswers[0]).toEqual(['DAN', 'ONO', 'ONS', 'QZX']);
		expect(answerPool(len3).has('ONO')).toBe(false);
	});

	it('falls back to the guess bank when no answer-bank word fits (ONS)', () => {
		const { likelyAnswers, unlikelyAnswers } = filterCandidates(
			len3State([
				{ guess: 'EEL', feedback: ['BBB'] },
				{ guess: 'TAD', feedback: ['BBB'] },
				{ guess: 'BIG', feedback: ['BBB'] },
				{ guess: 'CON', feedback: ['BYY'] }
			])
		);
		expect(likelyAnswers[0]).toEqual([]);
		expect(unlikelyAnswers[0]).toEqual(['ONO', 'ONS']);
	});

	it('keeps probable answers missing from the complete bank', () => {
		const withApp: SolverDataset = {
			...len3,
			guesses: [...len3.guesses, 'APP'],
			restrictedAnswers: [...len3.restrictedAnswers, 'APP']
		};
		expect(answerPool(withApp).has('APP')).toBe(true);
	});
});

describe('hard-mode legality per board (win-loop minor 6)', () => {
	const quordle = {
		boards: 4,
		feedbackMode: 'standard' as const,
		turns: [{ guess: 'EERIE', feedback: ['Y.YY.', 'Y....', '...Y.', '..Y..'] }]
	};

	it('flags the Jan 1 Quordle suggestion SAINT as illegal on 3 boards', () => {
		// SAINT drops yellow E/R on board 1, E on board 2, R on board 4.
		expect(hardModeBoards(quordle, 'SAINT')).toEqual({ legal: 1, unsolved: 4 });
	});

	it('accepts a guess reusing every hint', () => {
		const single = {
			boards: 1,
			feedbackMode: 'standard' as const,
			turns: [{ guess: 'CRANE', feedback: ['GY...'] }]
		};
		expect(hardModeBoards(single, 'CARGO')).toEqual({ legal: 1, unsolved: 1 });
		expect(hardModeBoards(single, 'CARGO'.replace('C', 'B'))).toEqual({
			legal: 0,
			unsolved: 1
		});
	});

	it('ignores solved boards', () => {
		const state2 = {
			boards: 2,
			feedbackMode: 'standard' as const,
			turns: [{ guess: 'BRAIN', feedback: ['GGGGG', '....Y'] }]
		};
		expect(hardModeBoards(state2, 'FUZZY')).toEqual({ legal: 0, unsolved: 1 });
		expect(hardModeBoards(state2, 'NUDGE')).toEqual({ legal: 1, unsolved: 1 });
	});
});

describe('cross-board entropy ranking + common-word preference (win-loop major 5, minor 8)', () => {
	it('ranks common AND above dictionary-mismatch DAN at 3 letters', () => {
		// Real probable pool after EEL all-gray (50 words); DAN had the best
		// raw split and was rejected by the original game.
		const pool = [
			'ACT', 'ADD', 'AID', 'AIM', 'AIR', 'AND', 'ANT', 'ANY', 'APP', 'APT',
			'ARC', 'ARM', 'ART', 'ASH', 'BAD', 'BAG', 'BAN', 'BAR', 'BAT', 'BID',
			'BIG', 'BIN', 'BUG', 'CAP', 'CAR', 'CAT', 'COD', 'COG', 'DIG', 'DIM',
			'DOG', 'DRY', 'FAR', 'FIN', 'HAM', 'HUT', 'MAD', 'MAN', 'MAP', 'NOW',
			'OAK', 'ODD', 'PAD', 'PAY', 'PIN', 'SAD', 'SHY', 'SIT', 'TIN', 'WAX'
		];
		const len3: SolverDataset = {
			length: 3,
			guesses: [...pool, 'DAN', 'TAD', 'EEL'],
			restrictedAnswers: pool,
			completeAnswers: [...pool, 'DAN'],
			easyRankings: {}
		};
		const suggestions = rankSuggestions(
			state({
				game: 'thirdle',
				wordLength: 3,
				dataset: len3,
				turns: [{ guess: 'EEL', feedback: ['BBB'] }]
			}),
			[pool],
			[['DAN']]
		);
		expect(suggestions[0].word).toBe('AND');
		expect(suggestions.slice(0, 3).map((suggestion) => suggestion.word)).toEqual([
			'AND',
			'PAD',
			'AID'
		]);
	});

	it('hard mode restricts suggestions to guesses legal on every unsolved board', () => {
		const hardState = state({
			game: 'quordle',
			boards: 4,
			hardMode: true,
			maxGuesses: 9,
			dataset: {
				...dataset,
				guesses: [...dataset.guesses, 'SAINT', 'RIVER', 'SIREE', 'RETIE'],
				restrictedAnswers: [...dataset.restrictedAnswers, 'RIVER', 'SIREE', 'RETIE']
			},
			turns: [
				{
					guess: 'EERIE',
					feedback: ['YBYBY', 'YBBBB', 'BBBYB', 'BBYBB']
				}
			]
		});
		const pools = [
			['VIPER', 'RIVER', 'PRIDE', 'TRICE', 'BRINE', 'CRIER'],
			['MATEY', 'EATEN', 'LEANT', 'MEANT', 'NEATH', 'HEART'],
			['SUSHI', 'SHIRE', 'SHINE', 'SHIRT', 'SHIED', 'SHIES'],
			['ROTOR', 'MOTOR', 'ROOST', 'ROOTS', 'TORSO', 'ORTS'.padEnd(5, 'X')]
		];
		const suggestions = rankSuggestions(hardState, pools, [[], [], [], []]);
		expect(suggestions.length).toBeGreaterThan(0);
		for (const suggestion of suggestions) {
			expect(hardModeBoards(hardState, suggestion.word)).toEqual({
				legal: 4,
				unsolved: 4
			});
		}
	});

	it('tight endgame prefers a guess that can solve a board over a pure probe', () => {
		const tightDataset: SolverDataset = {
			length: 5,
			guesses: ['CRANE', 'CRANK', 'SLATE', 'SLANT', 'TRACE'],
			restrictedAnswers: ['CRANE', 'CRANK', 'SLATE', 'SLANT'],
			completeAnswers: ['CRANE', 'CRANK', 'SLATE', 'SLANT'],
			easyRankings: {}
		};
		const suggestions = rankSuggestions(
			state({
				game: 'dordle',
				boards: 2,
				maxGuesses: 7,
				dataset: tightDataset,
				turns: Array.from({ length: 5 }, () => ({
					guess: 'AUDIO',
					feedback: ['BBBBB', 'BBBBB']
				}))
			}),
			[
				['CRANE', 'CRANK'],
				['SLATE', 'SLANT']
			],
			[[], []]
		);
		expect(['CRANE', 'CRANK', 'SLATE', 'SLANT']).toContain(suggestions[0].word);
	});
});

describe('loop-3 wordle replay fixes', () => {
	it('display order preserves TS ranking: DAN does not outrank AND by expected-remaining', () => {
		// Live Jan 2: DAN ≈6.6 expected was re-sorted above AND ≈6.8 by
		// normalizeSuggestions, undoing the common-word penalty, and the
		// original rejected DAN. TS order must survive to the screen.
		const tsList = [
			{ word: 'AND', average: 6.8, wrong: 0 },
			{ word: 'DAN', average: 6.6, wrong: 0 }
		];
		expect(
			orderSuggestionsForDisplay(tsList, 'typescript').suggestions.map((s) => s.word)
		).toEqual(['AND', 'DAN']);
		expect(orderSuggestionsForDisplay(tsList, 'wasm').suggestions.map((s) => s.word)).toEqual([
			'DAN',
			'AND'
		]);
	});

	it('canuckle degenerate complete bank prunes to the curated answer pool', () => {
		// Canuckle completeAnswers = whole guess bank: 1,388 possibilities
		// after MOOSE, LEEAR/BRENS on top. Curated bank is the pool.
		const canuckle: SolverDataset = {
			length: 5,
			guesses: ['MOOSE', 'LEEAR', 'BRENS', 'TAILS', 'STERN', 'CRANE', 'SLANT', 'TRAIL', 'PLANT', 'STEER', 'ABIDE', 'ACUTE', 'ADORE', 'AGILE', 'ALIVE', 'ALONE', 'AMBER', 'ANGLE', 'ANKLE', 'APPLE'],
			restrictedAnswers: ['MOOSE', 'TAILS', 'STERN', 'CRANE', 'SLANT'],
			completeAnswers: ['MOOSE', 'LEEAR', 'BRENS', 'TAILS', 'STERN', 'CRANE', 'SLANT', 'TRAIL', 'PLANT', 'STEER', 'ABIDE', 'ACUTE', 'ADORE', 'AGILE', 'ALIVE', 'ALONE', 'AMBER', 'ANGLE', 'ANKLE', 'APPLE'],
			officialAnswers: ['MOOSE', 'TAILS', 'STERN', 'CRANE', 'SLANT'],
			easyRankings: {}
		};
		expect(answerPool(canuckle).has('LEEAR')).toBe(false);
		const response = solveInTypeScript(
			state({
				game: 'canuckle',
				dataset: canuckle,
				maxGuesses: 6,
				turns: [{ guess: 'MOOSE', feedback: ['BBBYY'] }]
			})
		);
		expect(response.likelyAnswers[0]).toContain('STERN');
		// (LEEAR may sit in the declared fallback tier of this tiny fixture;
		// at real scale the 140-word curated pool never merges it.)
		expect(response.likelyAnswers[0]).not.toContain('LEEAR');
		// Loop-4: declared possibilities are suggestible (labelled
		// remaining possibilities), so in this tiny fixture BRENS may
		// appear below the curated candidates; at real scale it is
		// never declared after MOOSE. It must not outrank STERN.
		expect(response.suggestions[0].word).toBe('STERN');
	});

	it('anticipatory fallback: declared pool shrinks 8 -> 4 in the COL/-OL replay, never grows', () => {
		const len3: SolverDataset = {
			length: 3,
			guesses: ['EEL', 'AIL', 'COL', 'OWL', 'DOL', 'GUL', 'MOL', 'POL', 'PUL', 'SOL', 'DIM', 'MAD', 'MAP', 'PAD', 'SAD', 'ALL'],
			restrictedAnswers: ['ALL', 'MAD', 'MAP', 'PAD', 'SAD'],
			completeAnswers: ['ALL', 'AIL', 'COL', 'OWL', 'DIM', 'MAD', 'MAP', 'PAD', 'SAD'],
			easyRankings: {}
		};
		const at = (turns: SolverState['turns']) =>
			solveInTypeScript(state({ game: 'thirdle', wordLength: 3, dataset: len3, maxGuesses: 6, turns }));
		const afterAil = at([
			{ guess: 'EEL', feedback: ['BBG'] },
			{ guess: 'AIL', feedback: ['BBG'] }
		]);
		// Fallback tier already declared (SOL included) before it is
		// needed. Loop-4 promotion: with no most-likely answer left and
		// a small remainder, it presents as most-likely, not unlikely.
		expect(afterAil.likelyAnswers[0]).toContain('SOL');
		expect(afterAil.totalUnlikely).toBe(0);
		const afterCol = at([
			{ guess: 'EEL', feedback: ['BBG'] },
			{ guess: 'AIL', feedback: ['BBG'] },
			{ guess: 'COL', feedback: ['BGG'] }
		]);
		expect(afterCol.totalLikely + afterCol.totalUnlikely).toBeLessThan(
			afterAil.totalLikely + afterAil.totalUnlikely
		);
		expect(afterCol.likelyAnswers[0]).toEqual(expect.arrayContaining(['DOL', 'MOL', 'POL', 'SOL']));
		// Family endgame: top suggestion is a distinguishing probe, not a
		// one-by-one family member.
		expect(['DOL', 'MOL', 'POL', 'SOL']).not.toContain(afterCol.suggestions[0].word);
	});

	it('xordle found word: only exact partners remain, JUICE next after APPLE', () => {
		const xordleDataset: SolverDataset = {
			length: 5,
			guesses: ['CIDER', 'SLATE', 'APPLE', 'APPLY', 'JUICE', 'JUICY', 'ICILY'],
			restrictedAnswers: ['APPLE', 'APPLY', 'JUICE', 'JUICY', 'ICILY'],
			completeAnswers: ['APPLE', 'APPLY', 'JUICE', 'JUICY', 'ICILY'],
			easyRankings: {}
		};
		const { likely } = xordleCandidates(
			xordleDataset,
			[
				{ guess: 'CIDER', feedback: ['YYBYB'] },
				{ guess: 'APPLE', feedback: ['GGGGG'] }
			],
			'restricted'
		);
		expect(likely).toContain('JUICE');
		expect(likely).not.toContain('APPLE');
		expect(likely).not.toContain('APPLY');
	});

	it('quordle Jan 2: BERRY is listed on board 4 every round and declared counts sum', () => {
		// Driver retro-check claimed BERRY missing rounds 1-5; the engine
		// lists it first on board 4 (driver mapped answers to wrong
		// boards). Lock the invariant: true candidate listed, declared
		// total = sum of listed board lists.
		const quordleDataset: SolverDataset = {
			length: 5,
			guesses: ['EERIE', 'SLANT', 'DOCKS', 'FITCH', 'HITCH', 'BERRY', 'MERRY', 'FERRY', 'PERRY', 'CACAO', 'LODGE', 'PITCH'],
			restrictedAnswers: ['BERRY', 'MERRY', 'FERRY', 'CACAO', 'LODGE', 'PITCH'],
			completeAnswers: ['BERRY', 'MERRY', 'FERRY', 'PERRY', 'CACAO', 'LODGE', 'PITCH'],
			easyRankings: {}
		};
		const rounds: SolverState['turns'] = [
			{ guess: 'EERIE', feedback: ['BBBBB', 'BBBBG', 'BBBYB', 'BGGBB'] },
			{ guess: 'SLANT', feedback: ['BBYBB', 'BYBBB', 'BBBBY', 'BBBBB'] },
			{ guess: 'DOCKS', feedback: ['BYGBB', 'YGBBB', 'BBYBB', 'BBBBB'] },
			{ guess: 'FITCH', feedback: ['BBBYB', 'BBBBB', 'BGGGG', 'BBBBB'] },
			{ guess: 'HITCH', feedback: ['BBBYB', 'BBBBB', 'BGGGG', 'BBBBB'] }
		];
		for (let i = 0; i < rounds.length; i++) {
			const response = solveInTypeScript(
				state({ game: 'quordle' as never, boards: 4, dataset: quordleDataset, maxGuesses: 9, turns: rounds.slice(0, i + 1) })
			);
			expect(response.likelyAnswers[3]).toContain('BERRY');
			const listed = [...response.likelyAnswers, ...response.unlikelyAnswers].reduce(
				(sum, list) => sum + list.length,
				0
			);
			expect(response.totalLikely + response.totalUnlikely).toBe(listed);
		}
	});
});

describe('loop-4 wordle/canuckle fixes', () => {
	// CORPS line, 2027-01-02: RAISE YBBYB, COUNT GGBBB, ADAPT BBBGB.
	// CORPS is complete-bank only (not restricted), CORMS guess-bank only.
	const corpsDataset: SolverDataset = {
		length: 5,
		guesses: ['RAISE', 'COUNT', 'ADAPT', 'ADEPT', 'SHORT', 'SPOUT', 'CORDS', 'CORKS', 'CORPS', 'CORMS'],
		restrictedAnswers: ['RAISE', 'COUNT', 'ADAPT', 'ADEPT', 'SHORT'],
		completeAnswers: ['RAISE', 'COUNT', 'ADAPT', 'ADEPT', 'SHORT', 'CORDS', 'CORKS', 'CORPS'],
		easyRankings: {}
	};
	const corpsState = (turns: SolverState['turns'], extra: Partial<SolverState> = {}) =>
		state({ dataset: corpsDataset, maxGuesses: 6, turns, ...extra });

	it('empty default: saved turns are ignored, settings kept (a)', () => {
		const saved = JSON.stringify({
			bank: 'complete',
			hardMode: true,
			maxGuesses: 6,
			turns: [
				{ guess: 'CRANE', feedback: ['BBBBB'] },
				{ guess: 'CRANE', feedback: ['BBBBB'] }
			]
		});
		expect(parseSavedSolverSettings(saved)).toEqual({
			bank: 'complete',
			hardMode: true,
			maxGuesses: 6,
			warmleDistance: undefined
		});
		expect(parseSavedSolverSettings(null)).toEqual({});
		expect(parseSavedSolverSettings('not json')).toEqual({});
	});

	it('CORPS line: candidates before probes, sole survivor not unlikely (c, d)', () => {
		const afterCount = solveInTypeScript(
			corpsState([
				{ guess: 'RAISE', feedback: ['YBBYB'] },
				{ guess: 'COUNT', feedback: ['GGBBB'] }
			])
		);
		// 4 declared possibilities, presented as most likely (was
		// "0 probable, 4 unlikely"), candidates first, ADAPT labelled probe.
		expect(afterCount.totalLikely).toBe(4);
		expect(afterCount.totalUnlikely).toBe(0);
		expect(afterCount.likelyAnswers[0]).toEqual(
			expect.arrayContaining(['CORDS', 'CORKS', 'CORPS', 'CORMS'])
		);
		expect(afterCount.suggestions.slice(0, 4).map((s) => s.word).sort()).toEqual([
			'CORDS',
			'CORKS',
			'CORMS',
			'CORPS'
		]);
		const adapt = afterCount.suggestions.find((s) => s.word === 'ADAPT');
		expect(adapt?.note).toContain('probe — not a possible answer');
		expect(afterCount.suggestions.indexOf(adapt!)).toBeGreaterThan(3);

		const afterAdapt = solveInTypeScript(
			corpsState([
				{ guess: 'RAISE', feedback: ['YBBYB'] },
				{ guess: 'COUNT', feedback: ['GGBBB'] },
				{ guess: 'ADAPT', feedback: ['BBBGB'] }
			])
		);
		expect(afterAdapt.likelyAnswers[0]).toEqual(['CORPS']);
		expect(afterAdapt.totalUnlikely).toBe(0);
		expect(afterAdapt.suggestions[0].word).toBe('CORPS');
		expect(afterAdapt.suggestions[0].note).toContain('possible answer');
	});

	it('loop-5: every candidate shows possible answer + information score (CORMS)', () => {
		const afterCount = solveInTypeScript(
			corpsState([
				{ guess: 'RAISE', feedback: ['YBBYB'] },
				{ guess: 'COUNT', feedback: ['GGBBB'] }
			])
		);
		// CORMS is guess-bank only: zero entropy over the complete-bank
		// pool, ranking score slightly positive. It must still show a
		// score (0.00) like CORDS/CORKS/CORPS, with the same label the
		// opener list uses — no "remaining possibility" wording.
		for (const word of ['CORDS', 'CORKS', 'CORPS', 'CORMS']) {
			const suggestion = afterCount.suggestions.find((s) => s.word === word);
			expect(suggestion?.note).toMatch(/^possible answer · [\d.]+ information score$/);
		}
		const corms = afterCount.suggestions.find((s) => s.word === 'CORMS');
		expect(corms?.note).toBe('possible answer · 0.00 information score');
		for (const suggestion of afterCount.suggestions) {
			expect(suggestion.note).not.toContain('remaining possibility');
			expect(suggestion.note).toMatch(/information score$/);
		}
	});

	it('family probe still wins when guesses left < possibilities (c)', () => {
		const tight = solveInTypeScript(
			corpsState(
				[
					{ guess: 'RAISE', feedback: ['YBBYB'] },
					{ guess: 'COUNT', feedback: ['GGBBB'] }
				],
				{ maxGuesses: 3 }
			)
		);
		expect(tight.suggestions[0].note).toContain('probe — not a possible answer');
	});

	it('hard mode suggestions reuse revealed hints (c)', () => {
		const hard = solveInTypeScript(
			corpsState([{ guess: 'RAISE', feedback: ['YBBYB'] }], { hardMode: true })
		);
		// RAISE yellows R and S: every suggestion must contain both.
		for (const suggestion of hard.suggestions) {
			expect(suggestion.word).toContain('R');
			expect(suggestion.word).toContain('S');
		}
		expect(hard.suggestions.map((s) => s.word)).not.toContain('COUNT');
	});

	it('displayed information score descends with the ranking (e)', () => {
		const opener = solveInTypeScript(state({}));
		const scores = opener.suggestions.map((s) =>
			Number(/([\d.]+) information score/.exec(s.note ?? '')?.[1])
		);
		expect(scores.every((score) => Number.isFinite(score))).toBe(true);
		expect([...scores].sort((a, b) => b - a)).toEqual(scores);
	});

	it('large other-possible remainder is not promoted (d)', () => {
		const many: SolverDataset = {
			length: 5,
			guesses: ['AAAAA', 'BCDFG', 'BCDFH', 'BCDFJ', 'BCDFK', 'BCDFL', 'BCDFM', 'BCDFN', 'BCDFP', 'BCDFQ', 'BCDFR'],
			restrictedAnswers: ['AAAAA'],
			completeAnswers: ['AAAAA', 'BCDFG', 'BCDFH', 'BCDFJ', 'BCDFK', 'BCDFL', 'BCDFM', 'BCDFN', 'BCDFP', 'BCDFQ', 'BCDFR'],
			easyRankings: {}
		};
		const response = solveInTypeScript(
			state({ dataset: many, maxGuesses: 6, turns: [{ guess: 'AAAAA', feedback: ['BBBBB'] }] })
		);
		expect(response.totalLikely).toBe(0);
		expect(response.totalUnlikely).toBe(10);
	});
});
