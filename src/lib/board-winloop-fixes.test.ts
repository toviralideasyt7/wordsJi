import { describe, expect, it } from 'vitest';
import {
	BLANK,
	FILLED,
	MAX_GRID_DIMENSION,
	UNKNOWN,
	computeLineClues,
	countSolutionsCapped,
	generateLineArrangements,
	solveLineDP,
	solveNonogramHardened,
	validatePuzzle,
	validateSolution,
	type CellState,
	type Grid,
	type NonogramPuzzle
} from '$lib/solvers/nonogram/solver';

describe('nonogram NG-ENTRY-HANG / NG-DAILY-CAP / NG-AMBIG', () => {
	it('cap is 30 so a 25x30 daily fits, 31 is refused', () => {
		expect(MAX_GRID_DIMENSION).toBe(30);
		const daily: NonogramPuzzle = {
			rows: 25,
			cols: 30,
			rowClues: Array.from({ length: 25 }, () => [0]),
			colClues: Array.from({ length: 30 }, () => [0])
		};
		expect(validatePuzzle(daily)).toBeNull();
		expect(validatePuzzle({ ...daily, rows: 31, rowClues: Array.from({ length: 31 }, () => [0]) })).toMatch(/30/);
	});

	it('DP line solver matches arrangement enumeration on random lines', () => {
		let seed = 42;
		const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
		for (let trial = 0; trial < 300; trial++) {
			const length = 5 + Math.floor(rand() * 10);
			const picture: CellState[] = Array.from({ length }, () => (rand() < 0.45 ? FILLED : BLANK));
			const clues = computeLineClues(picture);
			const partial = picture.map((cell) => (rand() < 0.5 ? UNKNOWN : cell)) as CellState[];
			const dp = solveLineDP(clues, partial);
			const arrangements = generateLineArrangements(clues, length).filter((a) =>
				a.every((v, i) => partial[i] === UNKNOWN || partial[i] === v)
			);
			if (arrangements.length === 0) {
				expect(dp).toBeNull();
				continue;
			}
			const expected = partial
				.map((cell, i) => ({ cell, i }))
				.filter(({ cell, i }) => cell === UNKNOWN && arrangements.every((a) => a[i] === arrangements[0][i]))
				.map(({ i }) => ({ index: i, value: arrangements[0][i] }));
			expect(dp).toEqual(expected);
		}
	});

	it('sparse 30-cell line solves by DP instantly (enumeration would explode)', () => {
		const line = Array(30).fill(UNKNOWN) as CellState[];
		const started = performance.now();
		const determined = solveLineDP([1, 1, 1, 1, 1, 1], line);
		expect(performance.now() - started).toBeLessThan(50);
		expect(determined).toEqual([]);
		expect(solveLineDP([30], line)).toHaveLength(30);
		expect(solveLineDP([2, 2, 2], Array(10).fill(UNKNOWN) as CellState[])).not.toBeNull();
	});

	it('solves a real-shaped 25x30 puzzle and validates against its clues', () => {
		const rows = 25;
		const cols = 30;
		const picture: Grid = Array.from({ length: rows }, (_, r) =>
			Array.from({ length: cols }, (_, c) =>
				r === 0 || c === 0 || r === rows - 1 || c === cols - 1 || r === c || (r > 5 && r < 12 && c > 18 && c < 26)
					? FILLED
					: BLANK
			)
		);
		const puzzle: NonogramPuzzle = {
			rows,
			cols,
			rowClues: picture.map(computeLineClues),
			colClues: Array.from({ length: cols }, (_, c) => computeLineClues(picture.map((row) => row[c])))
		};
		const started = performance.now();
		const result = solveNonogramHardened(puzzle);
		const ms = performance.now() - started;
		expect(result.solved).toBe(true);
		expect(result.solution && validateSolution(result.solution, puzzle.rowClues, puzzle.colClues)).toBe(true);
		expect(ms).toBeLessThan(10000);
	});

	it('flags the ambiguous 5x5 from the QA report, and unique puzzles as unique', () => {
		const ambiguous: NonogramPuzzle = {
			rows: 5,
			cols: 5,
			rowClues: [[1], [1], [0], [0], [0]],
			colClues: [[1], [1], [0], [0], [0]]
		};
		expect(countSolutionsCapped(ambiguous, 2).count).toBe(2);
		expect(solveNonogramHardened(ambiguous).multipleSolutions).toBe(true);
		const unique: NonogramPuzzle = {
			rows: 3,
			cols: 3,
			rowClues: [[3], [1], [3]],
			colClues: [[1, 1], [3], [1, 1]]
		};
		expect(solveNonogramHardened(unique).multipleSolutions).toBe(false);
	});

	it('entry parse+validate for 55 clue lines stays far under a frame per keystroke', () => {
		const rowTexts = Array(25).fill('2 1 5 3');
		const colTexts = Array(30).fill('2 2 2');
		const parse = (t: string) => t.trim().split(/[\s,]+/).map(Number);
		const started = performance.now();
		for (let k = 0; k < 1000; k++) {
			const puzzle: NonogramPuzzle = {
				rows: 25,
				cols: 30,
				rowClues: rowTexts.map(parse),
				colClues: colTexts.map(parse)
			};
			validatePuzzle(puzzle);
		}
		expect((performance.now() - started) / 1000).toBeLessThan(2);
	});
});

import { readFileSync } from 'node:fs';
import { parseCommonWordRanks, solveBoggleWithDictionary } from '$lib/boggle-client';

describe('boggle B-JUNK', () => {
	// Only words the board could ever contain: same found set, tiny trie,
	// so this file does not starve parallel test files on a small VM.
	const boardLetters = new Set('AAYWTPHCSERTEWNS');
	const dictionary = readFileSync('static/dictionary.txt', 'utf8')
		.split('\n')
		.map((w) => w.trim().toUpperCase())
		.filter((w) => w.length >= 3 && w.length <= 8 && [...w].every((ch) => boardLetters.has(ch)));
	const ranks = parseCommonWordRanks(readFileSync('static/common-words.txt', 'utf8'));
	const board = 'AAYWTPHCSERTEWNS';
	const rejected = ['CYPHERS', 'HAPTENS', 'WESTERS', 'YAPSTER', 'APERCH', 'APHETA', 'CHAPES', 'CHERTS', 'CHYPRE'];

	it('daily board: junk sinks below every common word of its length', () => {
		const after = solveBoggleWithDictionary(board, 4, dictionary, ranks);
		// Old ordering: length desc, alphabetical within length.
		const before = [...after].sort(
			(a, b) => b.word.length - a.word.length || a.word.localeCompare(b.word)
		);
		const top14Before = before.slice(0, 14).map((w) => w.word);
		const top14After = after.slice(0, 14).map((w) => w.word);
		// QA evidence: 9 of the old top 14 were rejected by the game.
		expect(top14Before.filter((w) => rejected.includes(w)).length).toBe(9);
		expect(top14After.filter((w) => rejected.includes(w)).length).toBe(0);
		expect(after.slice(0, 5).map((w) => w.word)).toEqual(['CHAPTERS', 'WESTERNS', 'WESTERN', 'CHAPTER', 'PATENTS']);
		expect(after.slice(0, 14).every((w) => w.common)).toBe(true);
		// Obscure words are demoted and labelled, not deleted.
		for (const word of rejected) {
			const found = after.find((w) => w.word === word);
			expect(found?.common).toBe(false);
		}
	});

	it('common list is a small fraction of the full dictionary', () => {
		const dictBytes = readFileSync('static/dictionary.txt').byteLength;
		const commonBytes = readFileSync('static/common-words.txt').byteLength;
		expect(ranks.size).toBeGreaterThan(30000);
		expect(commonBytes).toBeLessThan(dictBytes / 10);
	});
});

import { filterProfanity, rankHangmanLetters } from '$lib/hangman-ranking';

describe('hangman H-SUGGEST-LOSE / H-PROFANITY', () => {
	it('opening suggestion is a high-coverage letter, not the worker entropy pick A', () => {
		// Real top candidates + frequencies from the live worker, 2027-01-01.
		const candidates = [
			{ word: 'really', frequency: 1174710 },
			{ word: 'people', frequency: 885915 },
			{ word: 'little', frequency: 869522 },
			{ word: 'please', frequency: 842120 },
			{ word: 'should', frequency: 823711 },
			{ word: 'before', frequency: 578606 },
			{ word: 'better', frequency: 520328 },
			{ word: 'things', frequency: 503642 },
			{ word: 'always', frequency: 503417 },
			{ word: 'around', frequency: 471463 }
		];
		const ranking = rankHangmanLetters(candidates, '______', '');
		// Top-10 truncation: L edges E here; with the worker's full top-100
		// the live simulation picks E first, then L (see report).
		expect(['e', 'l']).toContain(ranking[0].letter);
		expect(ranking[0].hitProbability).toBeGreaterThan(0.5);
		expect(ranking.findIndex((r) => r.letter === 'a')).toBeGreaterThanOrEqual(2);
	});

	it('late PUZZLE state suggests a PUZZLE letter (P/Z), and never a known/excluded letter', () => {
		const candidates = [
			{ word: 'jungle', frequency: 100000 },
			{ word: 'puzzle', frequency: 90000 },
			{ word: 'hustle', frequency: 80000 },
			{ word: 'puddle', frequency: 70000 },
			{ word: 'muzzle', frequency: 60000 },
			{ word: 'guzzle', frequency: 50000 },
			{ word: 'nuzzle', frequency: 40000 }
		];
		const ranking = rankHangmanLetters(candidates, '_u__le', 'iabrcd');
		expect(['p', 'z']).toContain(ranking[0].letter);
		expect(ranking.map((r) => r.letter)).not.toContain('u');
		expect(ranking.map((r) => r.letter)).not.toContain('a');
	});

	it('profanity is filtered from top answers but list never blanks', () => {
		const entries = [{ word: 'pulled' }, { word: 'fucked' }, { word: 'sudden' }];
		expect(filterProfanity(entries).map((e) => e.word)).toEqual(['pulled', 'sudden']);
		expect(filterProfanity([{ word: 'fucked' }])).toHaveLength(1);
	});
});

import { createEmptyBoard, kanoodleSolve } from '$lib/kanoodle/solver';

describe('kanoodle K-FREEZE', () => {
	it('find-all reports progress and hits the cap on an empty board', () => {
		const progress: number[] = [];
		const started = performance.now();
		const result = kanoodleSolve(createEmptyBoard(), {
			findAll: true,
			maxSolutions: 2000,
			onProgress: (found) => progress.push(found)
		});
		const ms = performance.now() - started;
		expect(result.totalCount).toBe(2000);
		expect(result.limitReached).toBe(true);
		expect(progress.length).toBeGreaterThan(10);
		expect(progress[progress.length - 1]).toBe(2000);
		// This is the work that used to block the main thread (~1.2s live);
		// it now runs in kanoodle.worker.ts. Recorded for the report.
		expect(ms).toBeGreaterThan(0);
	});

	it('quick solve still finds one solution fast', () => {
		const started = performance.now();
		const result = kanoodleSolve(createEmptyBoard(), { findAll: false, maxSolutions: 1 });
		expect(result.solved).toBe(true);
		expect(performance.now() - started).toBeLessThan(2000);
	});
});

import { buildWordLadderIndex, ladderObscurity, solveWordLadderWithIndex } from '$lib/word-ladder-logic';
import { createInitialBoard, solveMinesweeperJS } from '$lib/minesweeper/solver';
import type { Cell } from '$lib/minesweeper/types';

describe('word-ladder WL-JUNK', () => {
	it('BACK->FEED ladders lead with common intermediates, obscure sink', () => {
		const words = JSON.parse(readFileSync('static/4letterwords.json', 'utf8')).words as string[];
		const ranks = parseCommonWordRanks(readFileSync('static/common-words.txt', 'utf8'));
		const upper = words.map((w) => w.toUpperCase());
		const index = buildWordLadderIndex(upper, ranks);
		const result = solveWordLadderWithIndex(index, 'BACK', 'FEED', { maxSolutions: 10, mode: 'mixed' });
		expect(result.solutions.length).toBeGreaterThan(3);
		expect(result.solutions[0]).toEqual(['BACK', 'BANK', 'BAND', 'BEND', 'FEND', 'FEED']);
		const obscurities = result.solutions.map((path) => ladderObscurity(index, path));
		// Within the shortest bucket, obscurity is non-decreasing and the
		// BECK/GECK/GEED ladder is not in the first three shown.
		const shortest = result.solutions.filter((p) => p.length === result.solutions[0].length);
		const shortestObscurity = shortest.map((p) => ladderObscurity(index, p));
		expect([...shortestObscurity].sort((a, b) => a - b)).toEqual(shortestObscurity);
		expect(result.solutions.slice(0, 3).flat()).not.toContain('GECK');
		expect(obscurities[0]).toBeLessThan(15);
	});
});

describe('minesweeper MS-PROB-ALL / MS-INCONSISTENT', () => {
	it('opening marks at most five safest cells, each with a safety %', () => {
		const board = createInitialBoard(9, 9);
		board[4][4] = { value: 1, state: 'revealed' } as Cell;
		const result = solveMinesweeperJS(board, 10);
		expect(result.probabilityCells.length).toBeLessThanOrEqual(5);
		expect(result.probabilityCells.length).toBeGreaterThan(0);
		for (const [, , safety] of result.probabilityCells) {
			expect(safety).toBeGreaterThan(0.5);
			expect(safety).toBeLessThanOrEqual(1);
		}
	});

	it('centre 8 with 1 mine total is called out as inconsistent', () => {
		const board = createInitialBoard(9, 9);
		board[4][4] = { value: 8, state: 'revealed' } as Cell;
		const result = solveMinesweeperJS(board, 1);
		expect(result.inconsistent).toBe(true);
		expect(result.inconsistentReason).toMatch(/8.*needs 8 mines.*only 1 mine/);
		expect(result.probabilityCells).toEqual([]);
	});

	it('a consistent board is not flagged', () => {
		const board = createInitialBoard(9, 9);
		board[4][4] = { value: 1, state: 'revealed' } as Cell;
		expect(solveMinesweeperJS(board, 10).inconsistent).toBeFalsy();
	});
});

describe('loop-3 board replay fixes', () => {
	it('word-ladder QUIT->REAL: no profanity rung in any shown ladder (WL-PROFANITY)', () => {
		const words = JSON.parse(readFileSync('static/4letterwords.json', 'utf8')).words as string[];
		const ranks = parseCommonWordRanks(readFileSync('static/common-words.txt', 'utf8'));
		const index = buildWordLadderIndex(words.map((w) => w.toUpperCase()), ranks);
		const result = solveWordLadderWithIndex(index, 'QUIT', 'REAL', { maxSolutions: 10, mode: 'mixed' });
		expect(result.solutions.length).toBeGreaterThan(0);
		expect(result.solutions.flat()).not.toContain('SHIT');
		// Clean par ladder from the video segment is reachable.
		expect(result.solutions[0].length).toBeLessThanOrEqual(7);
	});

	it('weaver HONED->READY: commonOnly ladders use only real ranked words', () => {
		const words = JSON.parse(readFileSync('static/words.json', 'utf8')).words as string[];
		const ranks = parseCommonWordRanks(readFileSync('static/common-words.txt', 'utf8'));
		const lowerRanks = new Map([...ranks].map(([w, r]) => [w.toLowerCase(), r]));
		const index = buildWordLadderIndex(words.map((w) => w.toLowerCase()), lowerRanks);
		const junk = solveWordLadderWithIndex(index, 'honed', 'ready', { maxSolutions: 5, mode: 'short' });
		const clean = solveWordLadderWithIndex(index, 'honed', 'ready', {
			maxSolutions: 5, mode: 'short', commonOnly: true
		});
		expect(clean.solutions.length).toBeGreaterThan(0);
		for (const path of clean.solutions) {
			for (const rung of path.slice(1, -1)) {
				expect(lowerRanks.has(rung), `${rung} must be a ranked real word`).toBe(true);
			}
			expect(path).not.toContain('hoaed');
			expect(path).not.toContain('reard');
		}
		// The junk shortest ladder is shorter; the playable one is the
		// real-word ladder the video won with (12 moves) or better.
		expect(clean.solutions[0].length - 1).toBeLessThanOrEqual(12);
		expect(junk.solutions[0].length).toBeLessThan(clean.solutions[0].length);
	});

	it('boggle WEREN archaic form sinks below common words and is labelled obscure', () => {
		const ranks = parseCommonWordRanks(readFileSync('static/common-words.txt', 'utf8'));
		// Jan 2 daily board HNEP/TAEA/WRTB/EWZC; WEREN was #11.
		const dictionary = ['BENEATH', 'ENTREAT', 'REPEAT', 'REPENT', 'PATENT', 'BERTHA', 'WEREN', 'WERE', 'HERE', 'THERE', 'WHERE', 'ENTER', 'HEART', 'EARTH', 'BREATH', 'WREATH'];
		const found = solveBoggleWithDictionary('HNEPTAEAWRTBEWZC', 4, dictionary, ranks);
		const weren = found.find((w) => w.word === 'WEREN');
		if (weren) {
			expect(weren.common).toBe(false);
			const commonFivePlus = found.filter((w) => w.common && w.word.length >= 5);
			for (const word of commonFivePlus) {
				expect(found.indexOf(word)).toBeLessThan(found.indexOf(weren));
			}
		}
	});
});
