import type { Cell, SolverResult } from './types';

export function createInitialBoard(width: number, height: number): Cell[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({
      value: -2,
      state: 'hidden' as const,
    }))
  );
}

export function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

/** True when a keyboard event came from a form field / editable element, so
 * global solver shortcuts (R reset, digits, Backspace…) must not fire while
 * the user is typing board dimensions. MS-01. */
export function isEditableEventTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: unknown; isContentEditable?: unknown };
  if (el.isContentEditable === true) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function getNeighbors(x: number, y: number, width: number, height: number): Array<[number, number]> {
  const neighbors: Array<[number, number]> = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        neighbors.push([nx, ny]);
      }
    }
  }
  return neighbors;
}

export interface BoardPreset {
	name: string;
	width: number;
	height: number;
	mines: number;
}

/** Standard difficulties. Width is columns, height is rows — Expert is the
 * classic 30 wide x 16 high board. Loop-4 (l): the solver used to default
 * to 16x16/40 with no way to pick Beginner/Expert in one click. */
export const BOARD_PRESETS: BoardPreset[] = [
	{ name: 'Beginner', width: 9, height: 9, mines: 10 },
	{ name: 'Intermediate', width: 16, height: 16, mines: 40 },
	{ name: 'Expert', width: 30, height: 16, mines: 99 },
];

/** Tailwind classes per cell state. Loop-4 (p): a revealed 0 is flat, darker
 * and inset (`ms-revealed-zero`) so it never reads as a covered cell
 * (`ms-covered`, raised blue gradient) or as a numbered cell. */
export function cellStateClasses(cell: Cell, isHovered = false): string {
	if (cell.state === 'hidden') {
		return isHovered
			? 'ms-covered border-blue-700 bg-gradient-to-br from-blue-300 to-blue-500'
			: 'ms-covered border-blue-700 bg-gradient-to-br from-blue-400 to-blue-600';
	}
	if (cell.state === 'revealed' && cell.value === 0) {
		return 'ms-revealed-zero border-slate-400 bg-slate-300 shadow-inner';
	}
	if (cell.state === 'revealed' || cell.state === 'flagged') {
		return 'border-slate-400 bg-gradient-to-br from-slate-100 to-slate-200';
	}
	if (cell.state === 'greenFlag') {
		return 'border-teal-500 bg-gradient-to-br from-teal-100 to-teal-200';
	}
	if (cell.state === 'safe') {
		return 'border-amber-500 bg-gradient-to-br from-amber-100 to-amber-200';
	}
	return 'border-amber-600 bg-gradient-to-br from-amber-300 to-amber-500';
}

export type ParsedBoard =
	| { ok: true; board: Cell[][]; width: number; height: number; flags: number }
	| { ok: false; error: string };

/** Parse a pasted board: one row per line, `.`/`?`/`#` hidden, `F` flagged,
 * `0`-`8` revealed numbers. Spaces, tabs and commas between cells are
 * ignored. Loop-4 (n): hand-clicking ~45 cells per round was the entry
 * bottleneck. Any error returns ok:false and no board, so a bad paste can
 * never clobber the board already entered. */
export function parseBoardText(text: string): ParsedBoard {
	const lines = text
		.split(/\r?\n/)
		.map((line) => line.replace(/[\s,|]/g, ''))
		.filter((line) => line.length > 0);
	if (lines.length === 0) {
		return { ok: false, error: 'Paste is empty. Use one row per line: . for hidden, F for a flag, 0-8 for numbers.' };
	}
	const width = lines[0].length;
	const height = lines.length;
	if (width < 3 || width > 30 || height < 3 || height > 30) {
		return { ok: false, error: `Board is ${width} wide x ${height} high — each side must be between 3 and 30 cells.` };
	}
	const board: Cell[][] = [];
	let flags = 0;
	for (let y = 0; y < height; y += 1) {
		const line = lines[y];
		if (line.length !== width) {
			return {
				ok: false,
				error: `Row ${y + 1} has ${line.length} cells but row 1 has ${width}. Every row must be the same length — board not changed.`,
			};
		}
		const row: Cell[] = [];
		for (let x = 0; x < width; x += 1) {
			const ch = line[x];
			if (ch === '.' || ch === '?' || ch === '#') {
				row.push({ value: -2, state: 'hidden' });
			} else if (ch === 'F' || ch === 'f') {
				row.push({ value: -1, state: 'flagged' });
				flags += 1;
			} else if (ch >= '0' && ch <= '8') {
				row.push({ value: Number(ch), state: 'revealed' });
			} else {
				return {
					ok: false,
					error: `Row ${y + 1}, column ${x + 1}: "${ch}" is not valid. Use . for hidden, F for a flag, 0-8 for numbers — board not changed.`,
				};
			}
		}
		board.push(row);
	}
	return { ok: true, board, width, height, flags };
}

/** Serialize the entered board to the paste format. Solver overlays
 * (green safe markers, % guesses) export as hidden `.` — they are not
 * entered facts. Round-trips through parseBoardText. */
export function boardToText(board: Cell[][]): string {
	return board
		.map((row) =>
			row
				.map((cell) => {
					if (cell.state === 'flagged') return 'F';
					if (cell.state === 'revealed') return String(cell.value);
					return '.';
				})
				.join('')
		)
		.join('\n');
}

/** Result message. Loop-4 (o): mineCells only ever contains NEWLY found
 * mines, so say so and give the flagged total ("3 new mines found
 * (7 total flagged)") instead of a bare "3 mines found" next to 7 flags. */
export function buildSolveMessage(
	result: SolverResult,
	options: { flagsBefore?: number; allMoves?: boolean } = {}
): string {
	const flagsBefore = options.flagsBefore ?? 0;
	const allMoves = options.allMoves ?? false;
	if (result.inconsistent) {
		return `This board cannot be right: ${result.inconsistentReason ?? 'a number cannot be satisfied by its neighbours. Check the numbers and flags you entered.'}`;
	}
	if (result.safeCells.length > 0 || result.mineCells.length > 0) {
		const parts: string[] = [];
		if (result.safeCells.length > 0) {
			parts.push(
				`${result.safeCells.length} safe square${result.safeCells.length > 1 ? 's' : ''} found${allMoves ? '' : ' (green markers)'}`
			);
		}
		if (result.mineCells.length > 0) {
			const total = flagsBefore + result.mineCells.length;
			parts.push(
				`${result.mineCells.length} new mine${result.mineCells.length > 1 ? 's' : ''} found (${total} total flagged)${allMoves ? '' : ' (red flags)'}`
			);
		}
		return `${allMoves ? 'All moves found! ' : ''}${parts.join(' | ')}. Click a green marker and enter the number your game reveals there, then solve again — your entered numbers and flags stay put.`;
	}
	if (!allMoves && result.probabilityCells.length > 0) {
		const best = Math.max(...result.probabilityCells.map(([, , safety]) => safety));
		if (result.probabilityUniform) {
			return `No numbers entered yet, so every cell is equally likely to be safe (${Math.round(best * 100)}%). Click anywhere in your game, enter what it reveals, and solve again.`;
		}
		return `No definite move exists, so the ${result.probabilityCells.length} safest guess${result.probabilityCells.length > 1 ? 'es are' : ' is'} marked with a safety percentage — the highest is ${Math.round(best * 100)}% safe.`;
	}
	return allMoves
		? 'No definite moves found. Add more numbers to the board.'
		: 'No solution found. Please add more numbers to the board.';
}

export function countFlaggedMinesInBoard(board: Cell[][]): number {
  let count = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.state === 'flagged') count += 1;
    }
  }
  return count;
}

export function solveMinesweeperJS(board: Cell[][], totalMines: number): SolverResult {
  const width = board[0]?.length ?? 0;
  const height = board.length;
  const result: SolverResult = {
    safeCells: [],
    mineCells: [],
    probabilityCells: [],
  };

  const workBoard = cloneBoard(board);

  const isHidden = (x: number, y: number): boolean => {
    const cell = workBoard[y][x];
    return cell.state === 'hidden' || cell.state === 'question';
  };

  const isFlagged = (x: number, y: number): boolean => workBoard[y][x].state === 'flagged';
  const isRevealed = (x: number, y: number): boolean => workBoard[y][x].state === 'revealed';

  let changed = true;
  let iterations = 0;

  while (changed && iterations < 100) {
    changed = false;
    iterations += 1;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const cell = workBoard[y][x];
        if (cell.state !== 'revealed') continue;

        const neighbors = getNeighbors(x, y, width, height);
        const hiddenNeighbors: Array<[number, number]> = [];
        const flaggedNeighbors: Array<[number, number]> = [];

        for (const [nx, ny] of neighbors) {
          if (isHidden(nx, ny)) hiddenNeighbors.push([nx, ny]);
          else if (isFlagged(nx, ny)) flaggedNeighbors.push([nx, ny]);
        }

        const minesNeeded = cell.value - flaggedNeighbors.length;

        if (minesNeeded === 0 && hiddenNeighbors.length > 0) {
          for (const [nx, ny] of hiddenNeighbors) {
            if (!result.safeCells.some(([sx, sy]) => sx === nx && sy === ny)) {
              result.safeCells.push([nx, ny]);
              workBoard[ny][nx].state = 'safe';
              changed = true;
            }
          }
        }

        if (minesNeeded > 0 && hiddenNeighbors.length === minesNeeded) {
          for (const [nx, ny] of hiddenNeighbors) {
            if (!result.mineCells.some(([mx, my]) => mx === nx && my === ny)) {
              result.mineCells.push([nx, ny]);
              workBoard[ny][nx].state = 'flagged';
              changed = true;
            }
          }
        }
      }
    }

    if (!changed) {
      const constraints: Array<{ cells: Array<[number, number]>; mineCount: number }> = [];

      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const cell = workBoard[y][x];
          if (cell.state !== 'revealed') continue;

          const neighbors = getNeighbors(x, y, width, height);
          const hiddenCells: Array<[number, number]> = [];
          let flaggedCount = 0;

          for (const [nx, ny] of neighbors) {
            if (isHidden(nx, ny)) hiddenCells.push([nx, ny]);
            else if (isFlagged(nx, ny)) flaggedCount += 1;
          }

          const mineCount = cell.value - flaggedCount;
          if (hiddenCells.length > 0 && mineCount >= 0) {
            constraints.push({ cells: hiddenCells, mineCount });
          }
        }
      }

      for (let i = 0; i < constraints.length; i += 1) {
        for (let j = i + 1; j < constraints.length; j += 1) {
          const c1 = constraints[i];
          const c2 = constraints[j];

          const c1Set = new Set(c1.cells.map(([cx, cy]) => `${cx},${cy}`));
          const c2Set = new Set(c2.cells.map(([cx, cy]) => `${cx},${cy}`));

          if (c1.cells.length < c2.cells.length && c1.cells.every(([cx, cy]) => c2Set.has(`${cx},${cy}`))) {
            const diffCells = c2.cells.filter(([cx, cy]) => !c1Set.has(`${cx},${cy}`));
            const diffMines = c2.mineCount - c1.mineCount;
            applyConstraintDelta(diffCells, diffMines);
          }

          if (c2.cells.length < c1.cells.length && c2.cells.every(([cx, cy]) => c1Set.has(`${cx},${cy}`))) {
            const diffCells = c1.cells.filter(([cx, cy]) => !c2Set.has(`${cx},${cy}`));
            const diffMines = c1.mineCount - c2.mineCount;
            applyConstraintDelta(diffCells, diffMines);
          }
        }
      }
    }

    if (!changed) {
      const allHidden: Array<[number, number]> = [];
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (isHidden(x, y)) allHidden.push([x, y]);
        }
      }

      const flaggedCount = countFlaggedMinesInBoard(workBoard);
      const remainingMines = totalMines - flaggedCount;

      if (remainingMines === 0 && allHidden.length > 0) {
        for (const [nx, ny] of allHidden) {
          if (!result.safeCells.some(([sx, sy]) => sx === nx && sy === ny)) {
            result.safeCells.push([nx, ny]);
            workBoard[ny][nx].state = 'safe';
            changed = true;
          }
        }
      }

      if (remainingMines === allHidden.length && allHidden.length > 0) {
        for (const [nx, ny] of allHidden) {
          if (!result.mineCells.some(([mx, my]) => mx === nx && my === ny)) {
            result.mineCells.push([nx, ny]);
            workBoard[ny][nx].state = 'flagged';
            changed = true;
          }
        }
      }
    }
  }

  const remainingHidden: Array<[number, number]> = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isHidden(x, y)) remainingHidden.push([x, y]);
    }
  }

  const flaggedCount = countFlaggedMinesInBoard(workBoard);
  const remainingMines = totalMines - flaggedCount;

  // Loop-4 (m): % guesses are ONLY for when no definite move exists.
  // Previously they were computed unconditionally, so a board with certain
  // safe squares/mines also got a 77% guess marker — and, conversely, the
  // old safety > 50% filter could drop every guess on a no-definite-move
  // opening, contradicting How-to step 6. Now: definite moves -> no %;
  // no definite move -> always the five safest cells, whatever their %.
  const hasDefiniteMove = result.safeCells.length > 0 || result.mineCells.length > 0;
  if (!hasDefiniteMove && remainingHidden.length > 0 && remainingMines > 0) {
    // Frontier cells (touching a revealed number) get the average of the
    // local mine ratios around them. Untouched cells share whatever mines
    // the frontier is not expected to hold, uniformly.
    const frontierProbability = new Map<string, number>();
    for (const [x, y] of remainingHidden) {
      let totalWeight = 0;
      let weightedSum = 0;

      for (const [nx, ny] of getNeighbors(x, y, width, height)) {
        if (!isRevealed(nx, ny)) continue;

        const neighbor = workBoard[ny][nx];
        let hiddenCount = 0;
        let nearbyFlagged = 0;

        for (const [nnx, nny] of getNeighbors(nx, ny, width, height)) {
          if (isHidden(nnx, nny)) hiddenCount += 1;
          else if (isFlagged(nnx, nny)) nearbyFlagged += 1;
        }

        const minesNeeded = neighbor.value - nearbyFlagged;
        if (hiddenCount > 0 && minesNeeded >= 0 && minesNeeded <= hiddenCount) {
          weightedSum += Math.min(1, Math.max(0, minesNeeded / hiddenCount));
          totalWeight += 1;
        }
      }

      if (totalWeight > 0) {
        frontierProbability.set(`${x},${y}`, weightedSum / totalWeight);
      }
    }

    const untouched = remainingHidden.filter(([x, y]) => !frontierProbability.has(`${x},${y}`));
    const expectedFrontierMines = [...frontierProbability.values()].reduce((sum, p) => sum + p, 0);
    const untouchedProbability =
      untouched.length > 0
        ? Math.min(1, Math.max(0, (remainingMines - expectedFrontierMines) / untouched.length))
        : 0;

    const probabilities = new Map<string, number>();
    for (const [x, y] of remainingHidden) {
      probabilities.set(`${x},${y}`, frontierProbability.get(`${x},${y}`) ?? untouchedProbability);
    }
    result.probabilityUniform = frontierProbability.size === 0;

    // MS-PROB-ALL: mark only the five safest cells (with their safety %),
    // not every cell within 95% of the best — at an opening that was
    // 72 of 80 hidden cells, which is no guidance at all.
    const ranked = [...probabilities.entries()]
      .map(([key, probability]) => {
        const [x, y] = key.split(',').map(Number);
        return { x, y, safety: 1 - probability };
      })
      .sort((a, b) => b.safety - a.safety || a.y - b.y || a.x - b.x);
    for (const cell of ranked.slice(0, 5)) {
      result.probabilityCells.push([cell.x, cell.y, cell.safety]);
    }
  }

  // MS-03 / MS-INCONSISTENT: flag impossible boards instead of silently
  // giving confident moves — locally (a number vs its neighbours) and
  // globally (a number vs the total mine count: centre 8 with 1 mine
  // total is locally satisfiable but globally impossible).
  const totalFlagged = countFlaggedMinesInBoard(board);
  const minesLeft = totalMines - totalFlagged;
  let hiddenTotal = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.state === 'hidden' || cell.state === 'question') hiddenTotal += 1;
    }
  }
  if (minesLeft < 0) {
    result.inconsistent = true;
    result.inconsistentReason = `You have flagged ${totalFlagged} mines but the board only has ${totalMines}. Remove a flag or raise the mine count.`;
  } else if (minesLeft > hiddenTotal) {
    result.inconsistent = true;
    result.inconsistentReason = `${minesLeft} mines are left to place but only ${hiddenTotal} hidden cells remain. Check the mine count and the numbers you entered.`;
  }
  for (let y = 0; y < height && !result.inconsistent; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = board[y][x];
      if (cell.state !== 'revealed') continue;
      let flagged = 0;
      let unknown = 0;
      for (const [nx, ny] of getNeighbors(x, y, width, height)) {
        const n = board[ny][nx];
        if (n.state === 'flagged') flagged += 1;
        else if (n.state === 'hidden' || n.state === 'question') unknown += 1;
      }
      const needed = cell.value - flagged;
      if (needed < 0) {
        result.inconsistent = true;
        result.inconsistentReason = `The ${cell.value} at row ${y + 1}, column ${x + 1} already has ${flagged} flags around it — more than its number. One of those flags must be wrong.`;
      } else if (needed > unknown) {
        result.inconsistent = true;
        result.inconsistentReason = `The ${cell.value} at row ${y + 1}, column ${x + 1} needs ${needed} more mines around it but only has ${unknown} hidden neighbours. Check that number.`;
      } else if (needed > minesLeft) {
        result.inconsistent = true;
        result.inconsistentReason = `The ${cell.value} at row ${y + 1}, column ${x + 1} needs ${needed} mines around it, but only ${minesLeft} mine${minesLeft === 1 ? '' : 's'} remain${minesLeft === 1 ? 's' : ''} on the whole board. Check that number or the total mine count.`;
      }
    }
  }
  if (result.inconsistent) {
    result.safeCells = [];
    result.mineCells = [];
    result.probabilityCells = [];
  }

  return result;

  function applyConstraintDelta(diffCells: Array<[number, number]>, diffMines: number): void {
    if (diffMines === 0 && diffCells.length > 0) {
      for (const [nx, ny] of diffCells) {
        if (isHidden(nx, ny) && !result.safeCells.some(([sx, sy]) => sx === nx && sy === ny)) {
          result.safeCells.push([nx, ny]);
          workBoard[ny][nx].state = 'safe';
          changed = true;
        }
      }
    } else if (diffMines === diffCells.length && diffCells.length > 0) {
      for (const [nx, ny] of diffCells) {
        if (isHidden(nx, ny) && !result.mineCells.some(([mx, my]) => mx === nx && my === ny)) {
          result.mineCells.push([nx, ny]);
          workBoard[ny][nx].state = 'flagged';
          changed = true;
        }
      }
    }
  }
}
