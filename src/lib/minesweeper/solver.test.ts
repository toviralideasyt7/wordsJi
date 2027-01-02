import { describe, expect, it } from 'vitest';
import {
	BOARD_PRESETS,
	boardToText,
	buildSolveMessage,
	cellStateClasses,
	createInitialBoard,
	isEditableEventTarget,
	parseBoardText,
	solveMinesweeperJS,
} from './solver';
import type { Cell } from './types';

function boardWith(rows: string[]): Cell[][] {
	return rows.map((row) =>
		[...row].map((ch) => {
			if (ch === '?' || ch === '.') return { value: -2, state: 'hidden' as const };
			if (ch === 'F') return { value: -1, state: 'flagged' as const };
			if (ch === 'G') return { value: -2, state: 'greenFlag' as const };
			return { value: Number(ch), state: 'revealed' as const };
		})
	);
}

describe('minesweeper keyboard guard (MS-01)', () => {
	it('ignores shortcuts from inputs/textareas/selects/contentEditable', () => {
		expect(isEditableEventTarget({ tagName: 'INPUT' })).toBe(true);
		expect(isEditableEventTarget({ tagName: 'textarea' })).toBe(true);
		expect(isEditableEventTarget({ tagName: 'SELECT' })).toBe(true);
		expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
		expect(isEditableEventTarget({ tagName: 'BODY' })).toBe(false);
		expect(isEditableEventTarget({ tagName: 'BUTTON' })).toBe(false);
		expect(isEditableEventTarget(null)).toBe(false);
		expect(isEditableEventTarget(undefined)).toBe(false);
	});
});

describe('minesweeper solver', () => {
	it('solves a 3x3 board: mine in the corner is flagged', () => {
		const board = boardWith(['?10', '110', '000']);
		const result = solveMinesweeperJS(board, 1);
		expect(result.mineCells).toContainEqual([0, 0]);
		expect(result.inconsistent).toBeFalsy();
	});

	it('never re-marks a known-safe (green flag) cell as a mine (MS-02)', () => {
		// 1 at (1,0) touches hidden (0,0) and green-flagged (2,0)... use a
		// board where the only unknown neighbour is the mine and a safe cell
		// sits next to the same number.
		const board = boardWith(['?1G', '110', '000']);
		const result = solveMinesweeperJS(board, 1);
		expect(result.mineCells).toContainEqual([0, 0]);
		expect(result.mineCells).not.toContainEqual([2, 0]);
		expect(result.safeCells).not.toContainEqual([2, 0]);
	});

	it('flags inconsistent numbers instead of staying silent (MS-03)', () => {
		// A 1 with two flagged neighbours cannot be right.
		const board = boardWith(['F1F', '???', '???']);
		expect(solveMinesweeperJS(board, 2).inconsistent).toBe(true);
	});

	it('probabilities stay within [0, 1] on an empty board', () => {
		const result = solveMinesweeperJS(createInitialBoard(3, 3), 1);
		for (const [, , safety] of result.probabilityCells) {
			expect(safety).toBeGreaterThanOrEqual(0);
			expect(safety).toBeLessThanOrEqual(1);
		}
	});
});

describe('loop-4 (l) presets', () => {
	it('standard difficulties, Expert 30 wide x 16 high', () => {
		expect(BOARD_PRESETS).toEqual([
			{ name: 'Beginner', width: 9, height: 9, mines: 10 },
			{ name: 'Intermediate', width: 16, height: 16, mines: 40 },
			{ name: 'Expert', width: 30, height: 16, mines: 99 },
		]);
		for (const preset of BOARD_PRESETS) {
			const board = createInitialBoard(preset.width, preset.height);
			expect(board.length).toBe(preset.height);
			expect(board[0].length).toBe(preset.width);
		}
	});
});

describe('loop-4 (m) probability guidance', () => {
	it('opening with no definite move shows safety % and a sensible safest cell', () => {
		// Single revealed 1 in the middle of a Beginner board: its 8 hidden
		// neighbours hold 1 mine (87.5% safe each); untouched cells share the
		// other 9 mines over 72 cells (also 87.5%). No definite move exists.
		const rows = Array.from({ length: 9 }, (_, y) =>
			y === 4 ? '....1....' : '.........'
		);
		const result = solveMinesweeperJS(boardWith(rows), 10);
		expect(result.safeCells).toEqual([]);
		expect(result.mineCells).toEqual([]);
		expect(result.probabilityCells.length).toBe(5);
		for (const [, , safety] of result.probabilityCells) {
			expect(safety).toBeGreaterThan(0.8);
			expect(safety).toBeLessThanOrEqual(1);
		}
	});

	it('dense no-definite board still shows % (old >50% filter dropped all)', () => {
		// 3x3, centre 5, 5 mines among its 8 hidden neighbours: every cell
		// is 37.5% safe, but the player still needs the least-bad guesses.
		const board = boardWith(['...', '.5.', '...']);
		const result = solveMinesweeperJS(board, 5);
		expect(result.safeCells).toEqual([]);
		expect(result.mineCells).toEqual([]);
		expect(result.probabilityCells.length).toBe(5);
		const safeties = result.probabilityCells.map(([, , safety]) => safety);
		expect(Math.max(...safeties)).toBeLessThan(0.5);
		const [bestX, bestY] = result.probabilityCells[0];
		expect(Math.abs(bestX - 1)).toBeLessThanOrEqual(1);
		expect(Math.abs(bestY - 1)).toBeLessThanOrEqual(1);
	});

	it('no % guess markers when definite moves exist (round-1 board)', () => {
		const board = boardWith(['?10..', '110..', '000..', '.....', '.....']);
		const result = solveMinesweeperJS(board, 3);
		expect(result.mineCells).toContainEqual([0, 0]);
		expect(result.safeCells.length).toBeGreaterThan(0);
		expect(result.probabilityCells).toEqual([]);
	});
});

describe('loop-4 (n) paste/import', () => {
	it('round-trips board -> text -> board', () => {
		const text = '..F110...\n..100....\n..111....';
		const parsed = parseBoardText(text);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.width).toBe(9);
		expect(parsed.height).toBe(3);
		expect(parsed.flags).toBe(1);
		expect(boardToText(parsed.board)).toBe(text);
		const again = parseBoardText(boardToText(parsed.board));
		expect(again.ok && again.board).toEqual(parsed.board);
	});

	it('accepts spaces/commas as separators and ?/# as hidden', () => {
		const parsed = parseBoardText('. . F 1\n? # 1 0\n. . 1 1');
		expect(parsed.ok).toBe(true);
		if (parsed.ok) expect(boardToText(parsed.board)).toBe('..F1\n..10\n..11');
	});

	it('bad paste errors without producing a board (never clobbers)', () => {
		expect(parseBoardText('')).toMatchObject({ ok: false });
		expect(parseBoardText('....\n..\n....')).toMatchObject({ ok: false }); // ragged
		const bad = parseBoardText('...\n.x.\n...');
		expect(bad.ok).toBe(false);
		if (!bad.ok) expect(bad.error).toContain('Row 2, column 2');
		expect(parseBoardText('..\n..')).toMatchObject({ ok: false }); // too small
	});
});

describe('loop-4 (o) counts message', () => {
	it('labels new mines vs total flagged', () => {
		const message = buildSolveMessage(
			{ safeCells: [[0, 0]], mineCells: [[1, 0], [2, 0], [3, 0]], probabilityCells: [] },
			{ flagsBefore: 4 }
		);
		expect(message).toContain('3 new mines found (7 total flagged)');
		expect(message).toContain('1 safe square found');
	});
});

describe('loop-4 (p) revealed zero rendering', () => {
	it('zero cells get a distinct flat class, covered cells the raised one', () => {
		const zero = cellStateClasses({ value: 0, state: 'revealed' });
		const covered = cellStateClasses({ value: -2, state: 'hidden' });
		const number = cellStateClasses({ value: 1, state: 'revealed' });
		expect(zero).toContain('ms-revealed-zero');
		expect(zero).toContain('shadow-inner');
		expect(zero).not.toContain('gradient');
		expect(covered).toContain('ms-covered');
		expect(zero).not.toBe(covered);
		expect(zero).not.toBe(number);
	});
});
