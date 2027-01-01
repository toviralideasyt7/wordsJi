import { BETWEENLE_DAILY_WORDS, BETWEENLE_WORDS } from './data';
import { getPuzzleDateForGame } from '$lib/puzzle-window';
import type {
  BetweenleDailyAnswer,
  BetweenleGameMode,
  BetweenleGameSetup,
  BetweenleSolverResult,
} from './types';

export const BETWEENLE_START_DATE = new Date('2023-03-17T00:00:00');
export const BETWEENLE_FIRST_WORD = 'aaaaa';
export const BETWEENLE_LAST_WORD = 'zzzzz';
const BETWEENLE_WORD_INDEX = new Map(BETWEENLE_WORDS.map((word, index) => [word, index]));

export function parseDistance(distance: string): number {
  if (!distance || distance.trim() === '') return -1;
  const value = parseFloat(distance);
  return Number.isNaN(value) ? -1 : value;
}

/**
 * Validate solver input before suggesting anything. Returns a user-facing
 * error message, or null when the input is usable. One bound may be left
 * blank (the other side is then treated as the full range), but a bound
 * that is present must be a real dictionary word, the two bounds must
 * differ, and distances must be percentages between 0 and 100 — they are
 * never silently clamped.
 */
export function validateBetweenleInput(
  topWord: string,
  bottomWord: string,
  topDistance: string,
  bottomDistance: string
): string | null {
  const top = topWord.trim().toLowerCase();
  const bottom = bottomWord.trim().toLowerCase();

  if (!top && !bottom) {
    return 'Enter at least one bound word — the 5-letter word above or below your guess. Leave the other field blank if you only have one.';
  }
  for (const [label, word] of [['Top', top], ['Bottom', bottom]] as const) {
    if (!word) continue;
    if (!/^[a-z]{5}$/.test(word)) {
      return `${label} bound "${word.toUpperCase()}" is not a 5-letter word.`;
    }
    if (getWordIndex(word) < 0) {
      return `${label} bound "${word.toUpperCase()}" is not in the Betweenle word list — check the spelling against the game.`;
    }
  }
  if (top && bottom && top === bottom) {
    return `Both bounds are "${top.toUpperCase()}" — no word sits between a word and itself. Enter the different words shown above and below your guess.`;
  }
  for (const [label, distance] of [['Top', topDistance], ['Bottom', bottomDistance]] as const) {
    if (!distance || distance.trim() === '') continue;
    const value = parseFloat(distance);
    if (Number.isNaN(value) || value < 0 || value > 100) {
      return `${label} distance "${distance.trim()}" is not a percentage between 0 and 100. Copy the percentage shown in the game, or leave it blank.`;
    }
  }
  return null;
}

export function getWordIndex(word: string): number {
  if (!word || word.trim() === '') return -1;
  return BETWEENLE_WORD_INDEX.get(word.trim().toLowerCase()) ?? -1;
}

export function sanitizeBetweenleWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
}


export function getBetweenleWordPosition(word: string): number {
  const normalizedWord = sanitizeBetweenleWord(word);
  if (!normalizedWord) return 0;

  const exactIndex = BETWEENLE_WORD_INDEX.get(normalizedWord);
  if (exactIndex !== undefined) {
    return exactIndex;
  }

  let low = 0;
  let high = BETWEENLE_WORDS.length;

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (BETWEENLE_WORDS[mid] < normalizedWord) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return Math.max(0, low);
}


export function computeBetweenleSuggestion(
  topWord: string,
  bottomWord: string,
  topDistance: string,
  bottomDistance: string
): BetweenleSolverResult {
  const totalWords = BETWEENLE_WORDS.length;
  const normalizedTopWord = topWord.trim().toLowerCase();
  const normalizedBottomWord = bottomWord.trim().toLowerCase();
  const topIdx = getWordIndex(normalizedTopWord);
  const bottomIdx = getWordIndex(normalizedBottomWord);
  const topDist = parseDistance(topDistance);
  const bottomDist = parseDistance(bottomDistance);

  // Never suggest a word for unusable input (equal bounds, a bound that is
  // not in the dictionary, or an out-of-range percentage). Callers should
  // surface validateBetweenleInput's message instead.
  if (validateBetweenleInput(topWord, bottomWord, topDistance, bottomDistance) !== null) {
    return {
      boundTopIdx: 0,
      boundBottomIdx: -1,
      effectiveTopWord: normalizedTopWord,
      effectiveBottomWord: normalizedBottomWord,
      remaining: 0,
      suggestionIdx: -1,
      suggestionWord: '',
      isSolved: false,
      useDistance: false,
      closerTo: '',
      topDist,
      bottomDist,
    };
  }

  let boundTopIdx = 0;
  let boundBottomIdx = totalWords - 1;
  let effectiveTopWord = BETWEENLE_FIRST_WORD;
  let effectiveBottomWord = BETWEENLE_LAST_WORD;

  if (topIdx >= 0 && bottomIdx < 0) {
    boundTopIdx = topIdx + 1;
    boundBottomIdx = totalWords - 2;
    effectiveTopWord = normalizedTopWord;
  } else if (topIdx < 0 && bottomIdx >= 0) {
    boundTopIdx = 1;
    boundBottomIdx = bottomIdx - 1;
    effectiveBottomWord = normalizedBottomWord;
  } else if (topIdx >= 0 && bottomIdx >= 0) {
    boundTopIdx = topIdx + 1;
    boundBottomIdx = bottomIdx - 1;
    effectiveTopWord = normalizedTopWord;
    effectiveBottomWord = normalizedBottomWord;

    if (boundTopIdx > boundBottomIdx) {
      [boundTopIdx, boundBottomIdx] = [boundBottomIdx, boundTopIdx];
      [effectiveTopWord, effectiveBottomWord] = [effectiveBottomWord, effectiveTopWord];
    }
  }

  const remaining = Math.max(0, boundBottomIdx - boundTopIdx + 1);
  const binaryIdx = Math.floor((boundTopIdx + boundBottomIdx) / 2);

  let closerTo: 'top' | 'bottom' | '' = '';
  if (topDist >= 0 && bottomDist >= 0) {
    closerTo = topDist < bottomDist ? 'top' : 'bottom';
  } else if (topDist >= 0) {
    closerTo = 'top';
  } else if (bottomDist >= 0) {
    closerTo = 'bottom';
  }

  const actualTopIdx = topIdx >= 0 ? topIdx : 0;
  const actualBottomIdx = bottomIdx >= 0 ? bottomIdx : totalWords - 1;

  let fromTopIdx = -1;
  let fromBottomIdx = -1;
  let calculatedIdx = -1;
  let useDistance = false;

  if (topDist >= 0) {
    fromTopIdx = Math.round(actualTopIdx + (topDist / 100) * totalWords);
    useDistance = true;
  }

  if (bottomDist >= 0) {
    fromBottomIdx = Math.round(actualBottomIdx - (bottomDist / 100) * totalWords);
    useDistance = true;
  }

  const distanceConflict =
    fromTopIdx >= 0 && fromBottomIdx >= 0 ? Math.abs(fromTopIdx - fromBottomIdx) > 20 : false;
  const wouldLandOnBound =
    fromTopIdx >= 0 &&
    fromBottomIdx >= 0 &&
    (Math.round((fromTopIdx + fromBottomIdx) / 2) === topIdx ||
      Math.round((fromTopIdx + fromBottomIdx) / 2) === bottomIdx);

  if (fromTopIdx >= 0 && fromBottomIdx >= 0 && !distanceConflict && !wouldLandOnBound) {
    calculatedIdx = Math.round((fromTopIdx + fromBottomIdx) / 2);
  } else if (fromTopIdx >= 0 && fromBottomIdx >= 0 && (distanceConflict || wouldLandOnBound)) {
    calculatedIdx = closerTo === 'top' ? fromTopIdx : fromBottomIdx;
  } else if (fromTopIdx >= 0) {
    calculatedIdx = fromTopIdx;
  } else if (fromBottomIdx >= 0) {
    calculatedIdx = fromBottomIdx;
  }

  if (calculatedIdx >= 0) {
    calculatedIdx = Math.max(boundTopIdx, Math.min(boundBottomIdx, calculatedIdx));
  }

  const suggestionIdx = calculatedIdx >= 0 ? calculatedIdx : binaryIdx;
  const suggestionWord = BETWEENLE_WORDS[suggestionIdx] ?? '';
  const isSolved = remaining <= 1;

  return {
    boundTopIdx,
    boundBottomIdx,
    effectiveTopWord,
    effectiveBottomWord,
    remaining,
    suggestionIdx,
    suggestionWord,
    isSolved,
    useDistance,
    closerTo,
    topDist,
    bottomDist,
  };
}

export function toDateKey(date: Date): string {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  const year = normalized.getFullYear();
  const month = String(normalized.getMonth() + 1).padStart(2, '0');
  const day = String(normalized.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00Z`);
}

export function getBetweenlePuzzleNumber(date: Date): number {
  const startDate = new Date(BETWEENLE_START_DATE);
  startDate.setHours(0, 0, 0, 0);
  const targetDate = new Date(date);
  targetDate.setHours(0, 0, 0, 0);
  const daysDiff = Math.floor((targetDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  return daysDiff + 1;
}

export function getBetweenleAnswerForDate(date: Date): BetweenleDailyAnswer {
  const puzzleNumber = getBetweenlePuzzleNumber(date);
  const wordIndex =
    BETWEENLE_DAILY_WORDS.length > 0 ? (puzzleNumber - 1) % BETWEENLE_DAILY_WORDS.length : 0;

  return {
    date: toDateKey(date),
    word: BETWEENLE_DAILY_WORDS[wordIndex] ?? '',
    puzzleNumber,
  };
}

export function getRandomBetweenleWord(randomFn: () => number = Math.random): string {
  const source = BETWEENLE_DAILY_WORDS.length > 0 ? BETWEENLE_DAILY_WORDS : BETWEENLE_WORDS;
  const index = Math.floor(randomFn() * source.length);
  return source[index] ?? source[0] ?? '';
}


export function getBetweenleTodayAnswer(): BetweenleDailyAnswer {
  return getBetweenleAnswerForDate(getPuzzleDateForGame('betweenle'));
}

export function getBetweenleArchive(endDate: Date = getPuzzleDateForGame('betweenle')): BetweenleDailyAnswer[] {
  const archive: BetweenleDailyAnswer[] = [];
  const cursor = new Date(BETWEENLE_START_DATE);
  cursor.setHours(0, 0, 0, 0);

  const normalizedEnd = new Date(endDate);
  normalizedEnd.setHours(0, 0, 0, 0);

  while (cursor <= normalizedEnd) {
    archive.push(getBetweenleAnswerForDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return archive;
}

export function formatBetweenleDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
