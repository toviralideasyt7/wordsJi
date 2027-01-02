import rawAllSearches from './allsearches.json';

export interface SearchleSuggestion {
  word: string;
  /** 1-based rank in the suggestion list. Not a probability. */
  score: number;
  entropy: number;
  category: string;
}

export type SearchleFeedback = 'correct' | 'partial' | 'absent' | 'unknown';

export interface SearchleGuess {
  word: string;
  feedback: SearchleFeedback[];
}

interface SearchleSolverPuzzle {
  text: string;
  answer: string;
  luckyGuess: string;
  guesses?: string[];
}

// The bundled dataset repeats many prompts (609 rows, 415 unique
// texts); dedupe by prompt+answer so match counts and ordering are
// honest. Same prompt with a different answer is a real variant and
// is kept. Note the daily rotation pool (searchleData.ts) is a
// separate stale snapshot — verified newer prompts (e.g. 2027-01-01
// "why does my hair smell like" -> vinegar) are added here for the
// solver without shifting that pool's day-index rotation. Latest
// verified addition: 2027-01-02 "can owls" -> swim (won all-green in
// the original on camera); scripts/update-searchle-data.mjs checks the
// daily-games record for newer prompts on every data update.
const SEARCHLE_SOLVER_PUZZLES: SearchleSolverPuzzle[] = (() => {
  const seen = new Set<string>();
  const puzzles: SearchleSolverPuzzle[] = [];
  for (const entry of rawAllSearches as SearchleSolverPuzzle[]) {
    const key = `${entry.text.toLowerCase()}|${entry.answer.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    puzzles.push({
      text: entry.text,
      answer: entry.answer,
      luckyGuess: entry.luckyGuess,
      guesses: Array.isArray(entry.guesses) ? entry.guesses : []
    });
  }
  return puzzles;
})();

export const SEARCHLE_SOLVER_PUZZLE_COUNT = SEARCHLE_SOLVER_PUZZLES.length;

/**
 * Normalize a prompt for matching: case, curly apostrophes, missing-
 * word markers (... / ___ / …), and punctuation are all presentation,
 * not identity — "Why does my hair smell like...?", "why does my
 * hair smell like ___" and the dataset text must agree. Apostrophes
 * drop entirely so "cant" matches "can't".
 */
export function normalizeSearchlePrompt(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\.\.\.|\u2026|_{2,}/g, ' ')
    .replace(/'/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export type SearchleMatchKind = 'exact' | 'prefix' | 'fuzzy' | 'none';

/**
 * Match tier for a query against one dataset prompt, lower is better:
 * 0 exact, 1 prefix either way, 2 substring, 3 every query token
 * matches a prompt token (exact or as a prefix — partial last word
 * while typing), 4 high token overlap (>= 80% and >= 3 tokens, one
 * typo'd word). -1 = no match. Fuzzy tiers exist so a near-miss
 * prompt ranks its closest known prompt instead of dead-ending,
 * while unrelated prompts still return an honest no-match.
 */
function promptMatchTier(normalizedQuery: string, normalizedText: string): number {
  if (!normalizedQuery) return -1;
  if (normalizedText === normalizedQuery) return 0;
  if (normalizedText.startsWith(normalizedQuery) || normalizedQuery.startsWith(normalizedText)) {
    return 1;
  }
  if (normalizedText.includes(normalizedQuery)) return 2;

  const queryTokens = normalizedQuery.split(' ');
  const textTokens = normalizedText.split(' ');
  const tokenMatches = (token: string) =>
    textTokens.some((textToken) => textToken === token || textToken.startsWith(token) || token.startsWith(textToken));
  const matched = queryTokens.filter(tokenMatches).length;
  if (matched === queryTokens.length && queryTokens.length >= 2) return 3;
  // Typo tier (loop-3): every query token matches a prompt token exactly,
  // as a prefix, or within one edit (len >= 4) — "can owl", "smel like"
  // reach their prompt instead of dead-ending, while unrelated prompts
  // still return an honest no-match.
  const editWithinOne = (a: string, b: string) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  };
  const fuzzyTokenMatches = (token: string) =>
    textTokens.some(
      (textToken) =>
        textToken === token ||
        textToken.startsWith(token) ||
        token.startsWith(textToken) ||
        (token.length >= 4 && editWithinOne(token, textToken))
    );
  if (queryTokens.length >= 2 && queryTokens.every(fuzzyTokenMatches)) return 4;
  if (matched >= 3 && matched / Math.max(queryTokens.length, textTokens.length) >= 0.8) return 5;
  return -1;
}

export function getSearchlePromptSuggestions(partialPrompt: string, limit = 8): string[] {
  const normalizedPrompt = normalizeSearchlePrompt(partialPrompt);
  if (!normalizedPrompt) return [];

  const rankedMatches = SEARCHLE_SOLVER_PUZZLES.map((puzzle) => {
    const normalizedText = normalizeSearchlePrompt(puzzle.text);
    const rank = promptMatchTier(normalizedPrompt, normalizedText);
    return rank === -1
      ? null
      : {
          prompt: `${puzzle.text}...`,
          rank,
          lengthDiff: Math.abs(normalizedText.length - normalizedPrompt.length)
        };
  })
    .filter((entry): entry is { prompt: string; rank: number; lengthDiff: number } => entry !== null)
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.lengthDiff !== b.lengthDiff) return a.lengthDiff - b.lengthDiff;
      return a.prompt.localeCompare(b.prompt);
    });

  const seen = new Set<string>();
  const suggestions: string[] = [];

  for (const entry of rankedMatches) {
    const normalizedSuggestion = entry.prompt.toLowerCase();
    if (seen.has(normalizedSuggestion)) continue;
    seen.add(normalizedSuggestion);
    suggestions.push(entry.prompt);
    if (suggestions.length >= limit) break;
  }

  return suggestions;
}

function getOrderedPuzzleWords(puzzle: SearchleSolverPuzzle): string[] {
  const orderedWords = [puzzle.answer, puzzle.luckyGuess, ...(puzzle.guesses ?? [])];
  const seen = new Set<string>();

  return orderedWords
    .map((word) => word.trim().toLowerCase())
    .filter((word) => {
      if (!word || seen.has(word)) return false;
      seen.add(word);
      return true;
    });
}

function getPromptMatchOrdering(
  partialPrompt: string,
  matchingPuzzles: SearchleSolverPuzzle[]
): Map<string, number> {
  const normalizedPrompt = normalizeSearchlePrompt(partialPrompt);
  const exactMatches = matchingPuzzles.filter(
    (puzzle) => normalizeSearchlePrompt(puzzle.text) === normalizedPrompt
  );
  const orderedPuzzles = exactMatches.length > 0 ? exactMatches : matchingPuzzles;
  const ordering = new Map<string, number>();
  let nextIndex = 0;

  for (const puzzle of orderedPuzzles) {
    for (const word of getOrderedPuzzleWords(puzzle)) {
      if (ordering.has(word)) continue;
      ordering.set(word, nextIndex);
      nextIndex += 1;
    }
  }

  return ordering;
}

function calculateEntropy(word: string, allWords: string[]): number {
  if (allWords.length <= 1) return 0;

  const letterFreq: Record<string, number> = {};

  for (const w of allWords) {
    const letters = new Set(w.toLowerCase().split(''));
    for (const letter of letters) {
      letterFreq[letter] = (letterFreq[letter] || 0) + 1;
    }
  }

  let entropy = 0;
  const wordLetters = new Set(word.toLowerCase().split(''));

  for (const letter of wordLetters) {
    const p = (letterFreq[letter] || 0) / allWords.length;
    if (p > 0 && p < 1) {
      entropy -= p * Math.log2(p);
    }
  }

  return entropy;
}

function findMatchingPuzzles(partialPrompt: string): {
  puzzles: SearchleSolverPuzzle[];
  matchKind: SearchleMatchKind;
} {
  const normalizedPrompt = normalizeSearchlePrompt(partialPrompt);
  if (!normalizedPrompt) return { puzzles: [], matchKind: 'none' };

  const scored = SEARCHLE_SOLVER_PUZZLES.map((puzzle) => ({
    puzzle,
    tier: promptMatchTier(normalizedPrompt, normalizeSearchlePrompt(puzzle.text))
  })).filter((entry) => entry.tier !== -1);
  if (!scored.length) return { puzzles: [], matchKind: 'none' };

  // Only the best tier contributes completions: an exact prompt must
  // not borrow completions from merely similar prompts, and a fuzzy
  // prompt uses its closest known prompt(s) only.
  const bestTier = Math.min(...scored.map((entry) => entry.tier));
  const puzzles = scored
    .filter((entry) => entry.tier === bestTier)
    .map((entry) => entry.puzzle)
    .slice(0, 50);
  const matchKind: SearchleMatchKind =
    bestTier === 0 ? 'exact' : bestTier <= 2 ? 'prefix' : 'fuzzy';
  return { puzzles, matchKind };
}

/**
 * Wordle-pattern feedback for a guess against a candidate answer.
 * Searchle colours are positional (green = right letter/right place,
 * yellow = in the word/wrong place), so filtering must be too — the
 * old includes-only filter kept candidates the colours had ruled out.
 */
export function searchleFeedbackPattern(
  guess: string,
  candidate: string
): Array<'correct' | 'partial' | 'absent'> {
  const guessLower = guess.toLowerCase();
  const candidateLower = candidate.toLowerCase();
  const pattern: Array<'correct' | 'partial' | 'absent'> = new Array(guessLower.length).fill('absent');
  const remaining = new Map<string, number>();
  for (let i = 0; i < guessLower.length; i += 1) {
    if (guessLower[i] === candidateLower[i]) {
      pattern[i] = 'correct';
    } else if (candidateLower[i]) {
      remaining.set(candidateLower[i], (remaining.get(candidateLower[i]) ?? 0) + 1);
    }
  }
  for (let i = 0; i < guessLower.length; i += 1) {
    if (pattern[i] === 'correct') continue;
    const count = remaining.get(guessLower[i]) ?? 0;
    if (count > 0) {
      pattern[i] = 'partial';
      remaining.set(guessLower[i], count - 1);
    }
  }
  return pattern;
}

function filterWordsByFeedback(
  words: string[],
  guess: string,
  feedback: SearchleFeedback[]
): string[] {
  const guessLower = guess.toLowerCase().replace(/[^a-z]/g, '');
  return words.filter((word) => {
    const wordLower = word.toLowerCase();
    // Same-length single-word candidate: exact positional pattern
    // ('unknown' tiles are wildcards while feedback is being set).
    if (wordLower.length === guessLower.length && !wordLower.includes(' ')) {
      const pattern = searchleFeedbackPattern(guessLower, wordLower);
      return feedback.every((state, i) => state === 'unknown' || pattern[i] === state);
    }
    // Different length / multi-word completion: letter-presence counts.
    const presentLetters = new Map<string, number>();
    feedback.forEach((state, i) => {
      if (state === 'correct' || state === 'partial') {
        presentLetters.set(guessLower[i], (presentLetters.get(guessLower[i]) ?? 0) + 1);
      }
    });
    for (const [letter, needed] of presentLetters) {
      const have = [...wordLower].filter((char) => char === letter).length;
      if (have < needed) return false;
    }
    return feedback.every((state, i) => {
      if (state !== 'absent') return true;
      const letter = guessLower[i];
      if (presentLetters.has(letter)) return true;
      return !wordLower.includes(letter);
    });
  });
}

export function solveSearchle(
  prompt: string,
  previousGuesses: SearchleGuess[]
): {
  suggestions: SearchleSuggestion[];
  totalWords: number;
  matchingPuzzlesFound: number;
  matchKind: SearchleMatchKind;
  matchedPrompt: string | null;
} {
  const guessedWords = new Set(previousGuesses.map((g) => g.word.toLowerCase()));
  // Best-tier matches only: an exact prompt must not borrow
  // completions from merely similar prompts (travel / invest for
  // "is it safe to kiss a..."), a fuzzy prompt uses its closest known
  // prompt, and an unrelated prompt gets an honest empty result
  // instead of confident completions borrowed from elsewhere.
  const { puzzles: matchingPuzzles, matchKind } = findMatchingPuzzles(prompt);
  const promptOrdering = getPromptMatchOrdering(prompt, matchingPuzzles);
  let possibleAnswers: string[] = [];
  for (const puzzle of matchingPuzzles) {
    possibleAnswers.push(...getOrderedPuzzleWords(puzzle));
  }

  possibleAnswers = [...new Set(possibleAnswers)].filter((w) => !guessedWords.has(w));

  for (const guess of previousGuesses) {
    possibleAnswers = filterWordsByFeedback(possibleAnswers, guess.word, guess.feedback);
  }

  const promptCategory = (word: string): string => {
    const normalizedWord = word.toLowerCase();

    for (const puzzle of matchingPuzzles) {
      if (puzzle.answer.toLowerCase() === normalizedWord) return 'answer';
      if (puzzle.luckyGuess.toLowerCase() === normalizedWord) return 'lucky_guess';
      if ((puzzle.guesses ?? []).some((guess) => guess.toLowerCase() === normalizedWord)) {
        return 'extra_guess';
      }
    }

    return 'similar';
  };

  const suggestions: SearchleSuggestion[] = possibleAnswers.map((word) => ({
    word,
    score: 0, // replaced with the 1-based rank after sorting
    entropy: calculateEntropy(word, possibleAnswers),
    category: promptCategory(word)
  }));

  const categoryRank: Record<string, number> = {
    answer: 0,
    lucky_guess: 1,
    extra_guess: 2,
    similar: 3
  };

  suggestions.sort((a, b) => {
    const rankDifference = (categoryRank[a.category] ?? 99) - (categoryRank[b.category] ?? 99);
    if (rankDifference !== 0) return rankDifference;

    const promptOrderDifference =
      (promptOrdering.get(a.word.toLowerCase()) ?? Number.MAX_SAFE_INTEGER) -
      (promptOrdering.get(b.word.toLowerCase()) ?? Number.MAX_SAFE_INTEGER);
    if (promptOrderDifference !== 0) return promptOrderDifference;

    return b.entropy - a.entropy;
  });

  // Rank only. The old 100/95/90/... ladder was invented and presented
  // as a percentage chance; there is no probability model behind it.
  suggestions.forEach((s, idx) => {
    s.score = idx + 1;
  });

  return {
    suggestions,
    totalWords: possibleAnswers.length,
    matchingPuzzlesFound: matchingPuzzles.length,
    matchKind,
    matchedPrompt: matchingPuzzles[0] ? `${matchingPuzzles[0].text}...` : null
  };
}
