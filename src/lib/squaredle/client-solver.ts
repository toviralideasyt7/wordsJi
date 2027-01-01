const LETTER_FREQUENCY: Record<string, number> = {
  e: 1, t: 2, a: 3, o: 4, i: 5, n: 6, s: 7, h: 8, r: 9,
  d: 10, l: 11, c: 12, u: 13, m: 14, w: 15, f: 16, g: 17, y: 18,
  p: 19, b: 20, v: 21, k: 22, j: 23, x: 24, q: 25, z: 26
};

let wordSet: Set<string> | null = null;
let prefixSet: Set<string> | null = null;
let wordScores: Map<string, number> | null = null;
let dictionaryPromise: Promise<number> | null = null;

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

export interface FoundWord {
  word: string;
  length: number;
  score: number;
  path: Array<{ row: number; col: number }>;
  isBonus?: boolean;
}

export interface SolverResult {
  words: FoundWord[];
  totalWords: number;
  byLength: Record<number, FoundWord[]>;
  executionTime: number;
}

export interface OfficialPuzzle {
  grid: string[][];
  words: string[];
  bonusWords: string[];
  date: string;
  puzzleType: string;
}

function calculateWordScore(word: string): number {
  let score = 0;
  const normalized = word.toLowerCase();
  for (const char of normalized) {
    score += LETTER_FREQUENCY[char] || 15;
  }
  return Math.round(score * Math.pow(word.length, 1.5));
}

async function decompressGzip(response: Response): Promise<string> {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const decompressed = response.body?.pipeThrough(ds);

    if (!decompressed) {
      throw new Error('Missing compressed response body');
    }

    const reader = decompressed.getReader();
    const chunks: Uint8Array[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }

    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const combined = new Uint8Array(totalLength);
    let offset = 0;

    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.length;
    }

    return new TextDecoder().decode(combined);
  }

  const fallback = await fetch('/squaredle/words_alpha.txt');
  return await fallback.text();
}

/** Cell value for a blank/blocked cell (real Squaredle boards are shaped:
 * 2027-01-01 was STPY_/UZORL/ETEUA/LEVKC/_LUQO, 23 of 25 cells). */
export const SQUAREDLE_BLOCKED = '#';

function isPlayableCell(cell: string): boolean {
  return /^[a-z]$/.test(cell);
}

/**
 * Normalize any grid (typed, pasted, or from /api/squaredle-today) to
 * lowercase letters with SQUAREDLE_BLOCKED for every non-letter cell,
 * padded to a square with blocked cells. Shape-aware comparisons and
 * pathfinding both go through this so '' / '_' / ' ' blanks agree.
 */
export function normalizeSquaredleGrid(grid: string[][]): string[][] {
  const size = Math.max(grid.length, ...grid.map((row) => row.length), 0);
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      const cell = (grid[r]?.[c] || '').toLowerCase().trim();
      return isPlayableCell(cell) ? cell : SQUAREDLE_BLOCKED;
    })
  );
}

/** True when two grids are the same board, blanks included. */
export function squaredleGridsMatch(a: string[][], b: string[][]): boolean {
  const na = normalizeSquaredleGrid(a);
  const nb = normalizeSquaredleGrid(b);
  return (
    na.length === nb.length &&
    na.every((row, r) => row.every((cell, c) => cell === nb[r][c]))
  );
}

function pasteRowCells(line: string): string[] {
  const trimmed = line.trim();
  // Spaced single cells: "S T P Y _" (blank markers survive as tokens).
  if (/^[a-zA-Z_#](\s+[,|]?\s*[a-zA-Z_#])+$/.test(trimmed)) {
    return trimmed
      .split(/[\s,|]+/)
      .filter(Boolean)
      .map((token) => (/^[a-zA-Z]$/.test(token) ? token.toLowerCase() : SQUAREDLE_BLOCKED));
  }
  // Unspaced row: "STPY_" / "_LUQO" / "STPY" (short rows pad blocked).
  return trimmed
    .replace(/[,|\s]+/g, '')
    .split('')
    .filter((char) => /[a-zA-Z_#]/.test(char))
    .map((char) => (/^[a-zA-Z]$/.test(char) ? char.toLowerCase() : SQUAREDLE_BLOCKED));
}

/**
 * Parse a pasted Squaredle board. Accepts rows of unspaced letters
 * ("CATS\nDOGE\nPINS\nRATE"), shaped rows with blank cells marked
 * "_" or "#" ("STPY_\nUZORL\nETEUA\nLEVKC\n_LUQO"), spaced/comma-
 * separated letters, and a single unspaced string whose length is a
 * perfect square ("CATSDOGEPINSRATE", blanks included) or a multiple
 * of the current grid size. Short rows pad with blocked cells.
 * Returns a square grid of lowercase letters / SQUAREDLE_BLOCKED, or
 * null when no letters are present.
 */
export function parseSquaredlePaste(text: string, currentSize = 5): string[][] | null {
  const lines = text.split(/\r?\n/).filter((line) => /[a-zA-Z]/.test(line));
  if (!lines.length) return null;

  let rows: string[][];
  if (lines.length === 1) {
    const cells = pasteRowCells(lines[0]);
    if (!cells.some(isPlayableCell)) return null;
    const sqrt = Math.sqrt(cells.length);
    const size = Number.isInteger(sqrt)
      ? sqrt
      : cells.length % currentSize === 0
        ? currentSize
        : 0;
    if (!size) {
      // Not square and not chunkable by the current size: keep it as one
      // row so the caller can reject it with a size message.
      rows = [cells];
    } else {
      rows = [];
      for (let i = 0; i < cells.length; i += size) {
        rows.push(cells.slice(i, i + size));
      }
    }
  } else {
    rows = lines.map(pasteRowCells).filter((row) => row.length);
    if (!rows.length || !rows.flat().some(isPlayableCell)) return null;
  }

  return normalizeSquaredleGrid(rows);
}

export async function loadDictionary(onProgress?: (progress: number) => void): Promise<number> {
  if (wordSet && prefixSet) {
    return wordSet.size;
  }
  if (!dictionaryPromise) {
    dictionaryPromise = loadDictionaryUncached(onProgress).catch((error) => {
      // A failed load must not brick the solver for the session.
      dictionaryPromise = null;
      throw error;
    });
  }
  return dictionaryPromise;
}

async function loadDictionaryUncached(onProgress?: (progress: number) => void): Promise<number> {

  let text = '';

  try {
    const compressed = await fetch('/squaredle/words_alpha.txt.gz');
    if (compressed.ok) {
      text = await decompressGzip(compressed);
    } else {
      throw new Error('Compressed dictionary unavailable');
    }
  } catch {
    const fallback = await fetch('/squaredle/words_alpha.txt');
    if (!fallback.ok) {
      throw new Error('Failed to load dictionary');
    }
    text = await fallback.text();
  }

  const words = text
    .split('\n')
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word.length >= 2 && /^[a-z]+$/.test(word));

  // Build into locals and publish atomically: isDictionaryLoaded() must
  // never report ready while the prefix set is still incomplete.
  const nextWordSet = new Set(words);
  const nextPrefixSet = new Set<string>();
  const nextWordScores = new Map<string, number>();

  let processed = 0;
  const CHUNK_SIZE = 3000;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    for (let j = 1; j < word.length; j += 1) {
      nextPrefixSet.add(word.slice(0, j));
    }
    nextWordScores.set(word, calculateWordScore(word));
    processed += 1;

    if (onProgress && processed % 30000 === 0) {
      onProgress(Math.round((processed / words.length) * 100));
    }

    // Yield to main thread every CHUNK_SIZE words to prevent blocking
    if (processed % CHUNK_SIZE === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  wordSet = nextWordSet;
  prefixSet = nextPrefixSet;
  wordScores = nextWordScores;
  onProgress?.(100);
  return wordSet.size;
}

export function isDictionaryLoaded(): boolean {
  return wordSet !== null && prefixSet !== null;
}

export function getDictionarySize(): number {
  return wordSet?.size || 0;
}

function buildPrefixSet(words: Set<string>): Set<string> {
  const prefixes = new Set<string>();
  for (const word of words) {
    for (let i = 1; i < word.length; i += 1) {
      prefixes.add(word.slice(0, i));
    }
  }
  return prefixes;
}

function dfs(
  row: number,
  col: number,
  currentPrefix: string,
  path: Array<{ row: number; col: number }>,
  visited: boolean[][],
  grid: string[][],
  rows: number,
  cols: number,
  foundWords: Map<string, FoundWord>,
  targetWords: Set<string>,
  targetPrefixes: Set<string>,
  bonusWords?: Set<string>
) {
  visited[row][col] = true;

  if (targetWords.has(currentPrefix) && !foundWords.has(currentPrefix)) {
    foundWords.set(currentPrefix, {
      word: currentPrefix,
      length: currentPrefix.length,
      score: wordScores?.get(currentPrefix) || calculateWordScore(currentPrefix),
      path: [...path],
      isBonus: bonusWords?.has(currentPrefix) || false
    });
  }

  for (const [dr, dc] of DIRECTIONS) {
    const newRow = row + dr;
    const newCol = col + dc;

    if (newRow < 0 || newRow >= rows || newCol < 0 || newCol >= cols) continue;
    if (visited[newRow][newCol]) continue;

    const nextChar = grid[newRow][newCol];
    if (!nextChar) continue;

    const nextPrefix = currentPrefix + nextChar;
    if (!targetPrefixes.has(nextPrefix) && !targetWords.has(nextPrefix)) continue;

    path.push({ row: newRow, col: newCol });
    dfs(
      newRow,
      newCol,
      nextPrefix,
      path,
      visited,
      grid,
      rows,
      cols,
      foundWords,
      targetWords,
      targetPrefixes,
      bonusWords
    );
    path.pop();
  }

  visited[row][col] = false;
}

/**
 * Solve a (possibly shaped) grid against an explicit word set. Blocked /
 * blank cells are never entered and never stepped on, so words whose
 * only path crosses a blank are not found. Pure: no dictionary load,
 * which also makes the official-words solve instant.
 */
export function solveSquaredleWithWords(
  grid: string[][],
  targetWords: Set<string>,
  minWordLength = 4,
  bonusWords?: Set<string>
): SolverResult {
  const startedAt = performance.now();

  if (!grid.length || !grid[0]?.length) {
    return { words: [], totalWords: 0, byLength: {}, executionTime: 0 };
  }

  const normalizedGrid = grid.map((row) =>
    row.map((cell) => {
      const value = (cell || '').toLowerCase().trim();
      return isPlayableCell(value) ? value : '';
    })
  );
  const rows = normalizedGrid.length;
  const cols = Math.max(...normalizedGrid.map((row) => row.length));
  const foundWords = new Map<string, FoundWord>();
  const targetPrefixes =
    targetWords === wordSet && prefixSet ? prefixSet : buildPrefixSet(targetWords);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const startChar = normalizedGrid[row][col];
      if (!startChar) continue;
      if (!targetPrefixes.has(startChar) && !targetWords.has(startChar)) continue;

      const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
      dfs(
        row,
        col,
        startChar,
        [{ row, col }],
        visited,
        normalizedGrid,
        rows,
        cols,
        foundWords,
        targetWords,
        targetPrefixes,
        bonusWords
      );
    }
  }

  const words = Array.from(foundWords.values())
    .filter((entry) => entry.length >= minWordLength)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.length !== a.length) return b.length - a.length;
      return a.word.localeCompare(b.word);
    });

  const byLength: Record<number, FoundWord[]> = {};
  for (const word of words) {
    (byLength[word.length] ||= []).push(word);
  }

  return {
    words,
    totalWords: words.length,
    byLength,
    executionTime: performance.now() - startedAt
  };
}

export function solveSquaredle(
  grid: string[][],
  // Squaredle's minimum word length is 4; shorter dictionary entries
  // (QY, QU, MP, ...) are not playable words.
  minWordLength = 4,
  officialWords?: Set<string>,
  bonusWords?: Set<string>
): SolverResult {
  if (!officialWords && (!wordSet || !prefixSet)) {
    throw new Error('Dictionary not loaded. Call loadDictionary first.');
  }
  return solveSquaredleWithWords(grid, officialWords || wordSet!, minWordLength, bonusWords);
}

export async function fetchTodayPuzzle(): Promise<OfficialPuzzle | null> {
  try {
    const response = await fetch('/api/squaredle-today', {
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      throw new Error(`Squaredle today request failed: ${response.status}`);
    }
    const data = await response.json();

    if (data.success && data.grid) {
      return {
        grid: data.grid,
        words: data.words || data.validWords || [],
        bonusWords: data.bonusWords || [],
        date: data.date,
        puzzleType: data.puzzleType || 'daily'
      };
    }

    return null;
  } catch (error) {
    console.error('Failed to fetch Squaredle puzzle:', error);
    return null;
  }
}
