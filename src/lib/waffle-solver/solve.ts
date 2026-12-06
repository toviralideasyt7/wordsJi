/**
 * Waffle solver — pure TypeScript, runs inside a Web Worker.
 *
 * The board shows ONE colour per cell, but an intersection cell belongs to
 * two words, so its displayed yellow only promises the letter is needed in
 * at least one of the two words through that cell. Candidate filtering
 * therefore uses only conditions that are certainly true (green positions,
 * grey duplicate caps, yellows on single-word cells), and every assembled
 * grid is finally verified by recomputing the exact colours the game would
 * show for it and comparing them with the player's board.
 */

export type WaffleCellStatus = 'green' | 'yellow' | 'none';

const ACROSS: number[][] = [
  [0, 1, 2, 3, 4],
  [8, 9, 10, 11, 12],
  [16, 17, 18, 19, 20]
];
const DOWN: number[][] = [
  [0, 5, 8, 13, 16],
  [2, 6, 10, 14, 18],
  [4, 7, 12, 15, 20]
];
const LINES: number[][] = [...ACROSS, ...DOWN];
const INTERSECTIONS = new Set([0, 2, 4, 8, 10, 12, 16, 18, 20]);

function countLetters(word: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ch of word) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

/** The colours the game displays for a candidate solution grid. */
export function computeDisplayedColors(puzzle: string[], solution: string[]): WaffleCellStatus[] {
  const res: WaffleCellStatus[] = Array(21).fill('none');
  for (const cells of LINES) {
    const target = cells.map((i) => solution[i]);
    const current = cells.map((i) => puzzle[i]);
    const wc: WaffleCellStatus[] = Array(5).fill('none');
    const available = [...target];
    current.forEach((ch, i) => {
      if (ch === target[i]) {
        wc[i] = 'green';
        available[i] = '';
      }
    });
    current.forEach((ch, i) => {
      if (wc[i] === 'none') {
        const ix = available.indexOf(ch);
        if (ix !== -1) {
          wc[i] = 'yellow';
          available[ix] = '';
        }
      }
    });
    cells.forEach((idx, i) => {
      if (wc[i] === 'green') res[idx] = 'green';
      else if (wc[i] === 'yellow' && res[idx] !== 'green') res[idx] = 'yellow';
    });
  }
  return res;
}

function lineCandidates(
  cells: number[],
  board: string[],
  statuses: WaffleCellStatus[],
  words: string[]
): string[] {
  const minCount = new Map<string, number>();
  const capped = new Set<string>();
  const deferredCap = new Set<string>();
  for (const idx of cells) {
    const letter = board[idx];
    if (statuses[idx] === 'green') {
      minCount.set(letter, (minCount.get(letter) ?? 0) + 1);
    } else if (statuses[idx] === 'yellow') {
      if (INTERSECTIONS.has(idx)) deferredCap.add(letter);
      else minCount.set(letter, (minCount.get(letter) ?? 0) + 1);
    } else {
      capped.add(letter);
    }
  }
  return words.filter((word) => {
    for (let p = 0; p < 5; p++) {
      const idx = cells[p];
      const letter = board[idx];
      if (statuses[idx] === 'green' && word[p] !== letter) return false;
      if (statuses[idx] === 'yellow' && !INTERSECTIONS.has(idx) && word[p] === letter) return false;
    }
    const counts = countLetters(word);
    for (const [letter, min] of minCount) {
      if ((counts.get(letter) ?? 0) < min) return false;
    }
    for (const letter of capped) {
      if (deferredCap.has(letter)) continue;
      if ((counts.get(letter) ?? 0) !== (minCount.get(letter) ?? 0)) return false;
    }
    return true;
  });
}

export function solveWaffle(
  boardInput: string[],
  statuses: WaffleCellStatus[],
  dictionary: string[],
  maxSolutions = 20
): string[] {
  const board = boardInput.map((c) => (c || '').toUpperCase());
  if (board.length !== 21 || board.some((c) => !/^[A-Z]$/.test(c))) return [];

  const words = dictionary.map((w) => w.toUpperCase()).filter((w) => /^[A-Z]{5}$/.test(w));
  const candidates = LINES.map((cells) => lineCandidates(cells, board, statuses, words));
  if (candidates.some((list) => list.length === 0)) return [];

  const boardCounts = countLetters(board.join(''));
  const solutions: string[] = [];
  let budget = 3_000_000;

  const acrossOrder = [0, 1, 2].sort((a, b) => candidates[a].length - candidates[b].length);
  const chosen: (string | null)[] = Array(6).fill(null);

  function searchAcross(step: number): boolean {
    if (solutions.length >= maxSolutions || budget-- <= 0) return true;
    if (step === acrossOrder.length) return completeWithDown();
    const lineIdx = acrossOrder[step];
    for (const word of candidates[lineIdx]) {
      chosen[lineIdx] = word;
      const used = new Map<string, number>();
      let ok = true;
      for (let a = 0; a < 3 && ok; a++) {
        const w = chosen[a];
        if (!w) continue;
        for (const ch of w) {
          const n = (used.get(ch) ?? 0) + 1;
          if (n > (boardCounts.get(ch) ?? 0)) { ok = false; break; }
          used.set(ch, n);
        }
      }
      if (ok && searchAcross(step + 1)) return true;
      chosen[lineIdx] = null;
    }
    return false;
  }

  function completeWithDown(): boolean {
    const grid: (string | null)[] = Array(21).fill(null);
    const used = new Map<string, number>();
    for (let a = 0; a < 3; a++) {
      const word = chosen[a];
      if (!word) return false;
      LINES[a].forEach((idx, p) => {
        grid[idx] = word[p];
        used.set(word[p], (used.get(word[p]) ?? 0) + 1);
      });
    }
    const remaining = new Map<string, number>();
    for (const [ch, total] of boardCounts) {
      const left = total - (used.get(ch) ?? 0);
      if (left > 0) remaining.set(ch, left);
    }
    const downOptions: string[][] = [];
    for (let d = 3; d < 6; d++) {
      const cells = LINES[d];
      const options = candidates[d].filter((word) => {
        for (let p = 0; p < 5; p++) {
          const fixed = grid[cells[p]];
          if (fixed && word[p] !== fixed) return false;
        }
        return true;
      });
      if (options.length === 0) return false;
      downOptions.push(options);
    }
    const downOrder = [0, 1, 2].sort((a, b) => downOptions[a].length - downOptions[b].length);
    const picked: (string | null)[] = [null, null, null];

    function searchDown(step: number): boolean {
      if (solutions.length >= maxSolutions || budget-- <= 0) return true;
      if (step === downOrder.length) {
        const pool = new Map(remaining);
        for (let d = 0; d < 3; d++) {
          const word = picked[d];
          if (!word) return false;
          const cells = LINES[d + 3];
          for (let p = 0; p < 5; p++) {
            if (grid[cells[p]]) continue;
            const left = (pool.get(word[p]) ?? 0) - 1;
            if (left < 0) return false;
            pool.set(word[p], left);
          }
        }
        for (const left of pool.values()) if (left !== 0) return false;
        const out = grid.slice() as string[];
        for (let d = 0; d < 3; d++) {
          const word = picked[d] as string;
          const cells = LINES[d + 3];
          for (let p = 0; p < 5; p++) out[cells[p]] = word[p];
        }
        // Ground truth: the colours this grid would show must match.
        const shown = computeDisplayedColors(board, out);
        for (let i = 0; i < 21; i++) if (shown[i] !== statuses[i]) return false;
        solutions.push(out.join('').toLowerCase());
        return solutions.length >= maxSolutions;
      }
      const d = downOrder[step];
      const cells = LINES[d + 3];
      for (const word of downOptions[d]) {
        const pool = new Map(remaining);
        for (let e = 0; e < 3; e++) {
          const prev = picked[e];
          if (!prev) continue;
          const prevCells = LINES[e + 3];
          for (let p = 0; p < 5; p++) {
            if (grid[prevCells[p]]) continue;
            pool.set(prev[p], (pool.get(prev[p]) ?? 0) - 1);
          }
        }
        let ok = true;
        for (let p = 0; p < 5; p++) {
          if (grid[cells[p]]) continue;
          const left = (pool.get(word[p]) ?? 0) - 1;
          if (left < 0) { ok = false; break; }
          pool.set(word[p], left);
        }
        if (!ok) continue;
        picked[d] = word;
        if (searchDown(step + 1)) return true;
        picked[d] = null;
      }
      return false;
    }

    return searchDown(0);
  }

  searchAcross(0);
  return solutions;
}
