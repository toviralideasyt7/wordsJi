const CIPHER_ALPHABET = '5pyf0gcrl1a9oe3ui8d2htn67sqjkxbmw4vzPYFGCRLAOEUIDHTNSQJKXBMWVZ'.split('');

function rot12Decode(encoded: string): string {
  return Array.from(encoded)
    .map((char) => {
      const index = CIPHER_ALPHABET.indexOf(char);
      return index === -1
        ? char
        : CIPHER_ALPHABET[(index - 12 + CIPHER_ALPHABET.length) % CIPHER_ALPHABET.length];
    })
    .join('');
}

export function decodeWordList(encoded: string): string[] {
  if (!encoded || typeof encoded !== 'string') {
    return [];
  }

  try {
    const rot12Decoded = rot12Decode(encoded.trim());
    const base64Decoded = atob(rot12Decoded);
    return base64Decoded.split(',').filter((word) => word.length > 0);
  } catch (error) {
    console.error('Failed to decode Squaredle word list:', error);
    return [];
  }
}

/**
 * Extract the balanced [...] array starting at `openIndex`, honouring
 * quoted strings. Returns the inner text, or null if unbalanced.
 */
function extractArrayInner(text: string, openIndex: number): string | null {
  let depth = 0;
  let inString = false;
  for (let i = openIndex; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '[') depth += 1;
    else if (char === ']') {
      depth -= 1;
      if (depth === 0) return text.slice(openIndex + 1, i);
    }
  }
  return null;
}

function quotedStrings(text: string): string[] {
  return [...text.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) =>
    match[1].replace(/\\(.)/g, '$1')
  );
}

/**
 * Parse a board array into rows of cells. Shaped boards carry blank
 * cells inside the row strings ("stpy ", " luqo") — the old parser only
 * matched all-letter rows, silently dropping partial rows and returning
 * a truncated 3-row grid that 33/60 official words had no path on
 * (SQ-OFFICIAL-MISMATCH). Every row is kept; non-letter characters
 * become '' blank cells and short rows pad with blanks. Nested
 * per-cell arrays ([["s","t",...],...]) are handled too.
 */
export function parseSquaredleBoard(boardText: string): string[][] {
  // Accept the array with or without its outer brackets.
  const trimmed = boardText.trim();
  const boardInner =
    trimmed.startsWith('[') && extractArrayInner(trimmed, 0) !== null
      ? extractArrayInner(trimmed, 0)!
      : trimmed;
  const toCells = (row: string): string[] =>
    row.split('').map((char) => (/^[a-zA-Z]$/.test(char) ? char.toLowerCase() : ''));

  let rows: string[][];
  if (boardInner.includes('[')) {
    rows = [];
    let cursor = 0;
    while (cursor < boardInner.length) {
      const open = boardInner.indexOf('[', cursor);
      if (open === -1) break;
      const inner = extractArrayInner(boardInner, open);
      if (inner === null) break;
      const cells = quotedStrings(inner).flatMap(toCells);
      if (cells.length) rows.push(cells);
      cursor = open + inner.length + 2;
    }
  } else {
    rows = quotedStrings(boardInner).map(toCells).filter((row) => row.length);
  }

  const width = Math.max(0, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array(Math.max(0, width - row.length)).fill('')]);
}

export function parsePuzzleConfig(configText: string) {
  let dateStr = new Date().toISOString().split('T')[0];

  const todayMatch = configText.match(/gTodayDateStr\s*=\s*['"]([^'"]+)['"]/);
  if (todayMatch) {
    dateStr = todayMatch[1].replace(/\//g, '-');
  }

  const parsePuzzleData = (dateKey: string) => {
    // The live config escapes slashes in date keys ("2027\\/01\\/02");
    // accept the plain form too so a format change cannot blank the grid.
    // Require the ':' after the key so the gTodayDateStr line (same date,
    // unescaped, no colon) is never mistaken for the puzzle block.
    const escapedDateKey = dateKey.replace(/\//g, '\\/');
    const findBlockStart = (key: string): number => {
      let from = 0;
      for (;;) {
        const at = configText.indexOf(`"${key}"`, from);
        if (at === -1) return -1;
        const rest = configText.slice(at + key.length + 2);
        if (/^\s*:/.test(rest)) return at;
        from = at + 1;
      }
    };
    const plainStart = findBlockStart(dateKey);
    const blockStart = plainStart !== -1 ? plainStart : findBlockStart(escapedDateKey);
    if (blockStart === -1) {
      return null;
    }

    const nextBlock = configText.indexOf('"20', blockStart + 10);
    const blockEnd = nextBlock > 0 ? nextBlock : configText.length;
    const block = configText.slice(blockStart, blockEnd);

    let board: string[][] = [];
    const boardKey = block.indexOf('"board"');
    if (boardKey !== -1) {
      const open = block.indexOf('[', boardKey);
      const inner = open === -1 ? null : extractArrayInner(block, open);
      if (inner !== null) board = parseSquaredleBoard(inner);
    }

    const wordScoresMatch = block.match(/"wordScores":\s*"([^"]+)"/);
    const optionalScoresMatch = block.match(/"optionalWordScores":\s*"([^"]+)"/);

    return {
      board,
      words: wordScoresMatch ? decodeWordList(wordScoresMatch[1]) : [],
      bonusWords: optionalScoresMatch ? decodeWordList(optionalScoresMatch[1]) : []
    };
  };

  const mainPuzzle = parsePuzzleData(dateStr.replace(/-/g, '/'));
  const expressPuzzle = parsePuzzleData(`${dateStr.replace(/-/g, '/')}-xp`);

  return { dateStr, mainPuzzle, expressPuzzle };
}
