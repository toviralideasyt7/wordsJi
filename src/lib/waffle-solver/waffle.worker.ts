/// <reference lib="webworker" />
import { solveWaffle, type WaffleCellStatus } from './solve';
import wordsData from '$lib/wordle/words_5_wordlev7';

const data = wordsData as unknown as { words: string[]; valid: string[] };
const DICTIONARY: string[] = [...data.words, ...data.valid];

interface SolveRequest {
  board: string[];
  statuses: WaffleCellStatus[];
}

self.onmessage = (event: MessageEvent<SolveRequest>) => {
  const { board, statuses } = event.data;
  try {
    const solutions = solveWaffle(board, statuses, DICTIONARY);
    self.postMessage({ solutions });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
