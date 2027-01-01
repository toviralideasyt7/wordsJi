import { describe, expect, it } from 'vitest';
import { createInitialBoard, isEditableEventTarget, solveMinesweeperJS } from './solver';
import type { Cell } from './types';

function boardWith(rows: string[]): Cell[][] {
	return rows.map((row) =>
		[...row].map((ch) => {
			if (ch === '?') return { value: -2, state: 'hidden' as const };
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
