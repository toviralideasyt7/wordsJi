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

  if (
    remainingHidden.length > 0 &&
    remainingMines > 0
  ) {
    const probabilities = new Map<string, number>();
    const defaultProbability = Math.min(1, Math.max(0, remainingMines / remainingHidden.length));

    for (const [x, y] of remainingHidden) {
      probabilities.set(`${x},${y}`, defaultProbability);
    }

    for (const [x, y] of remainingHidden) {
      const neighbors = getNeighbors(x, y, width, height);
      let totalWeight = 0;
      let weightedSum = 0;

      for (const [nx, ny] of neighbors) {
        if (!isRevealed(nx, ny)) continue;

        const neighbor = workBoard[ny][nx];
        const nearby = getNeighbors(nx, ny, width, height);
        let hiddenCount = 0;
        let nearbyFlagged = 0;

        for (const [nnx, nny] of nearby) {
          if (isHidden(nnx, nny)) hiddenCount += 1;
          else if (isFlagged(nnx, nny)) nearbyFlagged += 1;
        }

        const minesNeeded = neighbor.value - nearbyFlagged;
        if (hiddenCount > 0 && minesNeeded >= 0 && minesNeeded <= hiddenCount) {
          const localProbability = Math.min(1, Math.max(0, (neighbor.value - nearbyFlagged) / hiddenCount));
          weightedSum += localProbability;
          totalWeight += 1;
        }
      }

      if (totalWeight > 0) {
        probabilities.set(`${x},${y}`, weightedSum / totalWeight);
      }
    }

    // MS-PROB-ALL: mark only the five safest cells (with their safety %),
    // not every cell within 95% of the best — at an opening that was
    // 72 of 80 hidden cells, which is no guidance at all.
    const ranked = [...probabilities.entries()]
      .map(([key, probability]) => {
        const [x, y] = key.split(',').map(Number);
        return { x, y, safety: 1 - probability };
      })
      .filter((cell) => cell.safety > 0.5)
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
