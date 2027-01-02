import { describe, expect, it } from 'vitest';
import { computeBetweenleSuggestion, validateBetweenleInput } from './betweenle/logic';
import { solveBoggleWithDictionary } from './boggle-client';
import { isCompleteEquation, normalizeEquationInput } from './nerdle-input';
import {
	getSearchlePromptSuggestions,
	normalizeSearchlePrompt,
	searchleFeedbackPattern,
	solveSearchle
} from './searchle/searchleSolver';
import {
	parseSquaredlePaste,
	solveSquaredleWithWords,
	squaredleGridsMatch,
	SQUAREDLE_BLOCKED
} from './squaredle/client-solver';
import { computeSwapChain } from './waffle-solver/swaps';
import { parseWafflePaste } from './waffle-solver/paste';
import {
	filterPhoodleStarters,
	orderPhoodleCandidates,
	orderPhoodleCandidatesByRank,
	phoodleFreqPenalty,
	rankPhoodleSuggestions
} from './phoodle-ranking';
import { parsePuzzleConfig, parseSquaredleBoard } from './squaredle/puzzle-decoder';
import {
	NERDLE_MODE_CONFIG,
	nerdleDefaultFeedback,
	nerdleShouldSkipValidation
} from './nerdle-modes';

describe('betweenle validation (BT-01/BT-01b/BT-02)', () => {
	it('rejects equal bounds instead of suggesting the bound itself', () => {
		expect(validateBetweenleInput('magic', 'magic', '', '')).toMatch(/itself/);
		const result = computeBetweenleSuggestion('magic', 'magic', '', '');
		expect(result.suggestionWord).toBe('');
		expect(result.remaining).toBe(0);
	});

	it('accepts arbitrary lexicographic bounds, incl. the game\'s own AAAAA/ZZZZZ (BT-EXACT-BOUNDS)', () => {
		// Live 2027-01-01: MAGIC guessed, game shows MAGIC/ZZZZZ at 1.4%.
		expect(validateBetweenleInput('MAGIC', 'ZZZZZ', '1.4', '')).toBeNull();
		expect(computeBetweenleSuggestion('MAGIC', 'ZZZZZ', '1.4', '').suggestionWord).toBe('mecca');
		expect(computeBetweenleSuggestion('MECCA', 'ZZZZZ', '0.03', '').suggestionWord).toBe('medic');
		expect(validateBetweenleInput('AAAAA', 'MAGIC', '', '')).toBeNull();
		const open = computeBetweenleSuggestion('AAAAA', 'ZZZZZ', '', '');
		expect(open.suggestionWord > 'aaaaa').toBe(true);
		expect(open.suggestionWord < 'zzzzz').toBe(true);
		// Non-dictionary bound strings position by insertion point.
		const arbitrary = computeBetweenleSuggestion('qqqqq', 'zzzzz', '', '');
		expect(arbitrary.suggestionWord > 'qqqqq').toBe(true);
		expect(arbitrary.suggestionWord < 'zzzzz').toBe(true);
		// Still rejects non-5-letter bounds.
		expect(validateBetweenleInput('magic', 'zzzz', '', '')).toMatch(/not a 5-letter/);
	});

	it('allows one blank bound and rejects out-of-range percentages', () => {
		expect(validateBetweenleInput('magic', '', '', '')).toBeNull();
		expect(validateBetweenleInput('', 'melon', '', '')).toBeNull();
		expect(validateBetweenleInput('magic', 'melon', '150', '')).toMatch(/between 0 and 100/);
		expect(validateBetweenleInput('magic', 'melon', '', '-5')).toMatch(/between 0 and 100/);
		expect(validateBetweenleInput('', '', '', '')).toMatch(/at least one bound/);
	});

	it('still suggests strictly between valid bounds', () => {
		const result = computeBetweenleSuggestion('magic', 'melon', '', '');
		expect(result.suggestionWord > 'magic').toBe(true);
		expect(result.suggestionWord < 'melon').toBe(true);
	});
});

describe('squaredle paste (SQ-01)', () => {
	it('parses unspaced rows', () => {
		expect(parseSquaredlePaste('CATS\nDOGE\nPINS\nRATE')).toEqual([
			['c', 'a', 't', 's'],
			['d', 'o', 'g', 'e'],
			['p', 'i', 'n', 's'],
			['r', 'a', 't', 'e']
		]);
	});

	it('parses a single unspaced string as a square board', () => {
		const grid = parseSquaredlePaste('CATSDOGEPINSRATE');
		expect(grid).toHaveLength(4);
		expect(grid?.[1]).toEqual(['d', 'o', 'g', 'e']);
	});

	it('parses spaced letters and rejects letter-free text', () => {
		expect(parseSquaredlePaste('C A T\nD O G\nP I N')?.[2]).toEqual(['p', 'i', 'n']);
		expect(parseSquaredlePaste('123 !!!')).toBeNull();
		expect(parseSquaredlePaste('')).toBeNull();
	});
});

describe('waffle swap chain (WF-SWAPS)', () => {
	const apply = (board: string, swaps: ReturnType<typeof computeSwapChain>) => {
		const cells = board.split('');
		for (const swap of swaps) {
			[cells[swap.from], cells[swap.to]] = [cells[swap.to], cells[swap.from]];
		}
		return cells.join('');
	};

	it('solves the 2027-01-01 board in the minimum number of swaps', () => {
		const board = 'BLROEEEGEDTOUEHCEATZR';
		// Across BARGE/OUTED/ETHER, down BOOZE/RETCH/ELDER, in cell order.
		const solution = 'BARGEOELOUTEDZCEETHER';
		expect(solution).toHaveLength(21);
		expect([...board].sort().join('')).toBe([...solution].sort().join(''));
		const swaps = computeSwapChain(board, solution);
		expect(apply(board, swaps)).toBe(solution);
		// A perfect Waffle score is 10 swaps; this board achieves it.
		expect(swaps.length).toBe(10);
	});

	it('handles direct swaps, 3-cycles and already-solved boards', () => {
		expect(computeSwapChain('ABC', 'ABC')).toEqual([]);
		expect(computeSwapChain('BAC', 'ABC')).toHaveLength(1);
		const cycle = computeSwapChain('BCA', 'ABC');
		expect(cycle).toHaveLength(2);
		expect(apply('BCA', cycle)).toBe('ABC');
	});

	it('is optimal against brute force on small duplicate-heavy boards', () => {
		const brute = (board: string, solution: string): number => {
			if (board === solution) return 0;
			const seen = new Map([[board, 0]]);
			let frontier = [board];
			while (frontier.length) {
				const next: string[] = [];
				for (const state of frontier) {
					const dist = seen.get(state)!;
					for (let i = 0; i < state.length; i += 1) {
						for (let j = i + 1; j < state.length; j += 1) {
							const cells = state.split('');
							[cells[i], cells[j]] = [cells[j], cells[i]];
							const swapped = cells.join('');
							if (swapped === solution) return dist + 1;
							if (!seen.has(swapped)) {
								seen.set(swapped, dist + 1);
								next.push(swapped);
							}
						}
					}
				}
				frontier = next;
			}
			return -1;
		};
		const boards: Array<[string, string]> = [
			['AABBC', 'ABCAB'],
			['EEAEE', 'EAE EE'.replace(' ', '')],
			['ABCAAB', 'AABCAB'],
			['CBAABC', 'AABBCC']
		];
		for (const [board, solution] of boards) {
			const swaps = computeSwapChain(board, solution);
			expect(apply(board, swaps)).toBe(solution);
			expect(swaps.length).toBe(brute(board, solution));
		}
	});
});

describe('nerdle input normalization (N-04)', () => {
	it('converts ^2 and x in Maxi instead of dropping them', () => {
		const result = normalizeEquationInput('3^2+4x7=31', { maxi: true, targetLength: 10 });
		expect(result.text).toBe('3²+4*7=31');
		expect(result.text).toHaveLength(9); // one more character completes a Maxi equation
		expect(isCompleteEquation(result.text, 9)).toBe(true);
	});

	it('keeps a trailing ^ pending while typing', () => {
		const pending = normalizeEquationInput('3^', { maxi: true, targetLength: 10 });
		expect(pending.text).toBe('3^');
		expect(pending.notice).toMatch(/Type 2 or 3/);
		expect(normalizeEquationInput('3^3', { maxi: true, targetLength: 10 }).text).toBe('3³');
	});

	it('reports rejected characters instead of silently dropping them', () => {
		const result = normalizeEquationInput('3^2=9', { maxi: false, targetLength: 8 });
		expect(result.text).toBe('32=9');
		expect(result.notice).toMatch(/only used in Maxi/);
		expect(normalizeEquationInput('12a34=46', { maxi: false, targetLength: 8 }).notice).toMatch(
			/not part of a Nerdle equation/
		);
		expect(normalizeEquationInput('4×7=28', { maxi: false, targetLength: 6 }).text).toBe('4*7=28');
		expect(normalizeEquationInput('8÷2=4', { maxi: false, targetLength: 6 }).text).toBe('8/2=4');
	});
});

describe('searchle ranking (SE-PCT/SE-LIST)', () => {
	it('ranks suggestions instead of inventing percentages', () => {
		const result = solveSearchle('is it safe to kiss a...', []);
		expect(result.suggestions[0]?.word).toBe('frog');
		expect(result.suggestions.map((s) => s.score)).toEqual(
			result.suggestions.map((_, i) => i + 1)
		);
		// Completions borrowed from other prompts do not fit this one.
		const words = result.suggestions.map((s) => s.word);
		expect(words).not.toContain('travel');
		expect(words).not.toContain('invest');
	});

	it('returns an honest empty result for a nonsense prompt', () => {
		const result = solveSearchle('zzzqqq nonsense prompt xyz...', []);
		expect(result.suggestions).toEqual([]);
		expect(result.matchingPuzzlesFound).toBe(0);
	});
});

describe('boggle Q tile (B-03)', () => {
	it('finds both Qu words and plain-Q words', () => {
		const words = solveBoggleWithDictionary('QATXXXXXX', 3, ['QAT', 'QUA', 'TAX', 'CAT'])
			.map((w) => w.word)
			.sort();
		expect(words).toContain('QAT');
		expect(words).toContain('QUA');
		expect(words).not.toContain('CAT');
	});
});

describe('squaredle blank cells (SQ-BLANK-CELLS)', () => {
	// Real 2027-01-01 board (Phoenix) / 2027-01-02 JST API date.
	const boardText = 'STPY_\nUZORL\nETEUA\nLEVKC\n_LUQO';
	const official60 =
		'cake care carp coke cure curl euro ever keel keto lack lake leek leer luck lure lyre opts oral poet pore pots pour pyre rack rake reel rote rots stop tell tore tote tots tour veer very veto yore your zero curly every leery lever queer quell revel store story tutor uvula ocular racket retell pretzel queerly racquet ukulele eucalyptus'.split(
			' '
		);

	it('pastes a shaped board with _ blanks, spaced blanks, and one-string form', () => {
		const grid = parseSquaredlePaste(boardText);
		expect(grid).toHaveLength(5);
		expect(grid?.[0]).toEqual(['s', 't', 'p', 'y', SQUAREDLE_BLOCKED]);
		expect(grid?.[4]).toEqual([SQUAREDLE_BLOCKED, 'l', 'u', 'q', 'o']);
		expect(parseSquaredlePaste('S T P Y _\nU Z O R L\nE T E U A\nL E V K C\n_ L U Q O')).toEqual(grid);
		expect(parseSquaredlePaste('STPY_UZORLETEUALEVKC_LUQO')).toEqual(grid);
		// Short rows pad blocked instead of shifting letters.
		expect(parseSquaredlePaste('STPY\nUZORL\nETEUA\nLEVKC\nLUQO')?.[0][4]).toBe(SQUAREDLE_BLOCKED);
	});

	it('pathfinding excludes blanks: all 60 official words found, dummy-X words not', () => {
		const grid = parseSquaredlePaste(boardText)!;
		const result = solveSquaredleWithWords(grid, new Set(official60), 4);
		expect(official60).toHaveLength(60);
		expect(result.totalWords).toBe(60);
		expect(result.words.map((w) => w.word).sort()).toEqual([...official60].sort());
		// Words only reachable through a dummy X in the blank corners.
		const withJunk = solveSquaredleWithWords(
			grid,
			new Set([...official60, 'keryx', 'calyx', 'xyla', 'oryx', 'telex']),
			4
		);
		expect(withJunk.totalWords).toBe(60);
		for (const word of result.words) {
			for (const step of word.path) {
				expect(grid[step.row][step.col]).not.toBe(SQUAREDLE_BLOCKED);
			}
		}
	});

	it('shape-aware grid match treats _ / space / empty blanks as equal', () => {
		const typed = parseSquaredlePaste(boardText)!;
		const api = [
			['s', 't', 'p', 'y', ''],
			['u', 'z', 'o', 'r', 'l'],
			['e', 't', 'e', 'u', 'a'],
			['l', 'e', 'v', 'k', 'c'],
			[' ', 'l', 'u', 'q', 'o']
		];
		expect(squaredleGridsMatch(typed, api)).toBe(true);
		expect(squaredleGridsMatch(typed, api.slice(1, 4))).toBe(false);
	});
});

describe('squaredle-today API parser (SQ-OFFICIAL-MISMATCH)', () => {
	// Inverse of decodeWordList (base64, then ROT+12 in the cipher
	// alphabet) so the fixture carries a real encoded word list.
	const encodeWordList = (words: string[]): string => {
		const alphabet = '5pyf0gcrl1a9oe3ui8d2htn67sqjkxbmw4vzPYFGCRLAOEUIDHTNSQJKXBMWVZ';
		return [...Buffer.from(words.join(','), 'utf8').toString('base64')]
			.map((char) => {
				const index = alphabet.indexOf(char);
				return index === -1 ? char : alphabet[(index + 12) % alphabet.length];
			})
			.join('');
	};
	const official60 =
		'cake care carp coke cure curl euro ever keel keto lack lake leek leer luck lure lyre opts oral poet pore pots pour pyre rack rake reel rote rots stop tell tore tote tots tour veer very veto yore your zero curly every leery lever queer quell revel store story tutor uvula ocular racket retell pretzel queerly racquet ukulele eucalyptus'.split(
			' '
		);

	it('keeps partial rows with blank placeholders instead of truncating to full rows', () => {
		const config = [
			'gTodayDateStr = "2027/01/02";',
			'var gPuzzleData = {',
			`"2027/01/02": {"board": ["stpy ", "uzorl", "eteua", "levkc", " luqo"], "wordScores": "${encodeWordList(official60)}", "optionalWordScores": "${encodeWordList(['ackee', 'akee'])}"},`,
			'"2027/01/02-xp": {"board": ["cats", "doge", "pins", "rate"], "wordScores": "' +
				encodeWordList(['cats']) +
				'"}',
			'};'
		].join('\n');
		const { dateStr, mainPuzzle, expressPuzzle } = parsePuzzleConfig(config);
		expect(dateStr).toBe('2027-01-02');
		expect(mainPuzzle?.board).toEqual([
			['s', 't', 'p', 'y', ''],
			['u', 'z', 'o', 'r', 'l'],
			['e', 't', 'e', 'u', 'a'],
			['l', 'e', 'v', 'k', 'c'],
			['', 'l', 'u', 'q', 'o']
		]);
		expect(mainPuzzle?.words).toEqual(official60);
		expect(mainPuzzle?.bonusWords).toEqual(['ackee', 'akee']);
		expect(expressPuzzle?.board).toHaveLength(4);
		// The full shaped grid solves to exactly the 60 official words
		// (the truncated 3-row grid only reached 57 via Load today).
		const solved = solveSquaredleWithWords(mainPuzzle!.board, new Set(mainPuzzle!.words), 4);
		expect(solved.totalWords).toBe(60);
	});

	it('parses the live escaped-slash date keys', () => {
		const config =
			'gTodayDateStr = "2027/01/02"; {"2027\\/01\\/02": {"board": ["stpy ","uzorl","eteua","levkc"," luqo"], "wordScores": "' +
			encodeWordList(official60) +
			'"}}';
		const { mainPuzzle } = parsePuzzleConfig(config);
		expect(mainPuzzle?.board).toHaveLength(5);
		expect(mainPuzzle?.board[0]).toEqual(['s', 't', 'p', 'y', '']);
		expect(mainPuzzle?.words).toEqual(official60);
	});

	it('parses nested per-cell boards and other blank markers', () => {
		expect(parseSquaredleBoard('["stpy_","uzorl"]')).toEqual([
			['s', 't', 'p', 'y', ''],
			['u', 'z', 'o', 'r', 'l']
		]);
		expect(parseSquaredleBoard('[["s","t","p","y",""],["u","z","o","r","l"]]')).toEqual([
			['s', 't', 'p', 'y', ''],
			['u', 'z', 'o', 'r', 'l']
		]);
		expect(parseSquaredleBoard('"cats","dog"')).toEqual([
			['c', 'a', 't', 's'],
			['d', 'o', 'g', '']
		]);
	});
});

describe('nerdle instant clue mode (ND-INSTANT-UI)', () => {
	it('configures Instant as an 8-char single-board classic clue mode', () => {
		expect(NERDLE_MODE_CONFIG.instant).toMatchObject({
			length: 8,
			boards: 1,
			baseMode: 'classic',
			clue: true
		});
	});

	it('skips /validate only for the clue row (clue -3164=/8 is not a valid equation)', () => {
		expect(nerdleShouldSkipValidation('instant', 0)).toBe(true);
		expect(nerdleShouldSkipValidation('instant', 1)).toBe(false);
		expect(nerdleShouldSkipValidation('classic', 0)).toBe(false);
		expect(nerdleShouldSkipValidation('classic', 0, { skipValidation: true })).toBe(true);
	});

	it('defaults clue feedback to present (purple), normal guesses to absent', () => {
		expect(nerdleDefaultFeedback('instant', 0)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
		expect(nerdleDefaultFeedback('instant', 1)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
		expect(nerdleDefaultFeedback('classic', 0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
		expect(nerdleDefaultFeedback('micro', 0)).toHaveLength(5);
	});
});

describe('searchle prompt matching (SE-PROMPT-NO-MATCH)', () => {
	it('solves the 2027-01-01 prompt in every format variant', () => {
		for (const variant of [
			'why does my hair smell like',
			'why does my hair smell like...',
			'Why does my hair smell like...?',
			'why does my hair smell like ___',
			'  WHY   does my hair smell like … '
		]) {
			const result = solveSearchle(variant, []);
			expect(result.matchKind).toBe('exact');
			expect(result.suggestions[0]?.word).toBe('vinegar');
		}
	});

	it('normalizes punctuation, apostrophes and markers', () => {
		expect(normalizeSearchlePrompt("Why can't I own a...?")).toBe('why cant i own a');
		expect(normalizeSearchlePrompt('why can’t i own a ___')).toBe('why cant i own a');
		expect(solveSearchle('why cant i own a', []).suggestions[0]?.word).toBe('tank');
	});

	it('fuzzy-matches a typo / partial prompt to the closest known prompt', () => {
		const typo = solveSearchle('why does my hair smel like...', []);
		expect(typo.matchKind).toBe('fuzzy');
		expect(typo.matchedPrompt).toContain('hair smell');
		expect(typo.suggestions[0]?.word).toBe('vinegar');
		expect(getSearchlePromptSuggestions('why does my hair smel')).toContain(
			'why does my hair smell like...'
		);
		// Known prompts still work (live probes).
		expect(solveSearchle('is it safe to kiss a...', []).suggestions[0]?.word).toBe('frog');
		expect(solveSearchle('do cows have...', []).suggestions[0]?.word).toBe('horns');
	});

	it('keeps an honest no-match for unrelated prompts', () => {
		const result = solveSearchle('zzzqqq nonsense prompt xyz...', []);
		expect(result.matchKind).toBe('none');
		expect(result.matchedPrompt).toBeNull();
		expect(result.suggestions).toEqual([]);
	});

	it('filters by positional feedback, incl. off-list guesses (SE-FEEDBACK-OFFLIST)', () => {
		// Live loop: POPCORN .....YY, BURNING ..YYY.Y, answer VINEGAR.
		expect(searchleFeedbackPattern('popcorn', 'vinegar')).toEqual([
			'absent', 'absent', 'absent', 'absent', 'absent', 'partial', 'partial'
		]);
		const afterPopcorn = solveSearchle('why does my hair smell like...', [
			{
				word: 'popcorn',
				feedback: ['absent', 'absent', 'absent', 'absent', 'absent', 'partial', 'partial']
			}
		]);
		expect(afterPopcorn.suggestions.map((entry) => entry.word)).toContain('vinegar');
		// A green in the wrong place for vinegar rules it out positionally.
		const wrongGreen = solveSearchle('why does my hair smell like...', [
			{
				word: 'popcorn',
				feedback: ['correct', 'absent', 'absent', 'absent', 'absent', 'partial', 'partial']
			}
		]);
		expect(wrongGreen.suggestions.map((entry) => entry.word)).not.toContain('vinegar');
	});
});

describe('waffle paste (WF-PASTE)', () => {
	const board = 'BLROEEEGEDTOUEHCEATZR'; // 2027-01-01 daily

	it('distributes a 21-letter string across all cells', () => {
		expect(parseWafflePaste(board)?.join('')).toBe(board);
		expect(parseWafflePaste(board.toLowerCase())?.join('')).toBe(board);
		expect(parseWafflePaste('BLROE\nEEG\nEDTOU\nEHC\nEATZR')?.join('')).toBe(board);
	});

	it('accepts a 5x5 grid with marked holes and a 25-letter string', () => {
		expect(parseWafflePaste('BLROE\nE_E_G\nEDTOU\nE_H_C\nEATZR')?.join('')).toBe(board);
		expect(parseWafflePaste('BLROEEXEXGEDTOUEXHXCEATZR')?.join('')).toBe(board);
	});

	it('fills partial pastes from the start cell and rejects letter-free text', () => {
		const partial = parseWafflePaste('ABC', 18);
		expect(partial?.slice(18)).toEqual(['A', 'B', 'C']);
		expect(partial?.slice(0, 18).every((cell) => cell === '')).toBe(true);
		expect(parseWafflePaste('123 !!!')).toBeNull();
		expect(parseWafflePaste('')).toBeNull();
	});
});

describe('phoodle junk re-ranking (PH-JUNK)', () => {
	// Real WASM output after PIZZA .Y... (2027-01-01 loop, answer CLINK).
	const wasmBest = [
		{ word: 'teils', entropy: 5.6752, expected_remaining: 36.89, is_possible_answer: true, freq_score: 30 },
		{ word: 'tries', entropy: 5.6668, expected_remaining: 38.44, is_possible_answer: true, freq_score: 138 },
		{ word: 'teins', entropy: 5.6231, expected_remaining: 36.75, is_possible_answer: true, freq_score: 30 },
		{ word: 'reins', entropy: 5.58, expected_remaining: 36.38, is_possible_answer: true, freq_score: 106 },
		{ word: 'stire', entropy: 5.5641, expected_remaining: 36.38, is_possible_answer: true, freq_score: 10 },
		{ word: 'stile', entropy: 5.5257, expected_remaining: 38.29, is_possible_answer: true, freq_score: 57 },
		{ word: 'cries', entropy: 5.4612, expected_remaining: 42.79, is_possible_answer: true, freq_score: 137 }
	];

	it('best guess is a plausible common word, not TEILS', () => {
		const ranked = rankPhoodleSuggestions(wasmBest);
		expect(ranked[0].word).toBe('tries');
		expect(ranked.findIndex((entry) => entry.word === 'teils')).toBeGreaterThan(1);
		expect(phoodleFreqPenalty(30)).toBeGreaterThan(phoodleFreqPenalty(138));
	});

	it('orders candidates common-first and drops junk starters', () => {
		const common = new Set(['blind', 'crane', 'trace', 'slate', 'clink']);
		expect(orderPhoodleCandidates(['beedi', 'benis', 'blimy', 'blind', 'clink'], common)).toEqual([
			'blind',
			'clink',
			'beedi',
			'benis',
			'blimy'
		]);
		expect(
			filterPhoodleStarters(['salet', 'crane', 'trace', 'slate', 'prate', 'carle'], common)
		).toEqual(['crane', 'trace', 'slate']);
	});
});

describe('loop-3 phoodle candidate prune (PH-JUNK residual)', () => {
	it('BIZZO sinks below FIZZY/DIZZY by frequency rank', async () => {
		const { readFileSync } = await import('node:fs');
		const ranks = new Map<string, number>();
		for (const line of readFileSync('static/common-words.txt', 'utf8').split('\n')) {
			const word = line.trim().toUpperCase();
			if (word && !ranks.has(word)) ranks.set(word, ranks.size);
		}
		// Jan 2 candidates after PIZZA .GGG. / DIZZY .GGGG.
		const ordered = orderPhoodleCandidatesByRank(['bizzo', 'fizzy', 'dizzy', 'tizzy'], ranks);
		expect(ordered[0]).toBe('dizzy');
		expect(ordered.indexOf('fizzy')).toBeLessThan(ordered.indexOf('bizzo'));
		expect(ordered[ordered.length - 1]).toBe('bizzo');
	});
});

describe('loop-3 searchle dataset lag (SE-PROMPT-NO-MATCH)', () => {
	it('solves the 2027-01-02 prompt "can owls..." -> swim in every variant', () => {
		for (const prompt of ['can owls...', 'can owls', 'Can Owls ___', 'can owls?']) {
			const result = solveSearchle(prompt, []);
			expect(result.matchKind).toBe('exact');
			expect(result.suggestions[0]?.word).toBe('swim');
		}
	});

	it('fuzzy typo/prefix fallback reaches the prompt instead of dead-ending', () => {
		expect(solveSearchle('can owl...', []).suggestions[0]?.word).toBe('swim');
		expect(solveSearchle('why does my hair smel like...', []).suggestions[0]?.word).toBe('vinegar');
		expect(getSearchlePromptSuggestions('can ow')).toContain('can owls...');
		// Unrelated prompts still get an honest no-match.
		expect(solveSearchle('zqxjkv blorp...', []).matchKind).toBe('none');
	});
});
