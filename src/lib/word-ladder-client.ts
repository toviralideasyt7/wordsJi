import {
	buildWordLadderIndex,
	solveWordLadderWithIndex,
	type SolveWordLadderOptions,
	type SolveWordLadderResult,
	type SolutionMode,
	type WordLadderIndex
} from '$lib/word-ladder-logic';

export type DictionaryType = 'wordauditor' | 'twl' | 'sowpods';
export type WordListCase = 'upper' | 'lower';

interface WordsData {
	words: string[];
}

export const WORDAUDITOR_WORD_LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const WORDAUDITOR_FILES: Record<number, string> = {
	3: '/3letterwords.json',
	4: '/4letterwords.json',
	5: '/words.json',
	6: '/6letterwords.json',
	7: '/7letterwords.json',
	8: '/8letterwords.json',
	9: '/9letterwords.json',
	10: '/10letterwords.json',
	11: '/11letterwords.json',
	12: '/12letterwords.json'
};

const textDictionaryCache = new Map<'twl' | 'sowpods', Promise<Map<number, Set<string>>>>();
const wordAuditorCache = new Map<string, Promise<Set<string>>>();
const indexCache = new Map<string, Promise<WordLadderIndex>>();

/** Cache an in-flight load, but evict it on failure so retry can succeed. */
function cachePromise<K, V>(cache: Map<K, Promise<V>>, key: K, load: () => Promise<V>): Promise<V> {
	let cached = cache.get(key);
	if (!cached) {
		cached = load().catch((error) => {
			cache.delete(key);
			throw error;
		});
		cache.set(key, cached);
	}
	return cached;
}

function normalizeWords(words: Iterable<string>, wordCase: WordListCase): Set<string> {
	const normalized = new Set<string>();

	for (const word of words) {
		const cleanWord = word.trim();
		if (!cleanWord) continue;
		normalized.add(wordCase === 'upper' ? cleanWord.toUpperCase() : cleanWord.toLowerCase());
	}

	return normalized;
}

function getWordAuditorFile(length: number): string | null {
	return WORDAUDITOR_FILES[length] ?? null;
}

async function loadTextDictionary(type: 'twl' | 'sowpods'): Promise<Map<number, Set<string>>> {
	return cachePromise(textDictionaryCache, type, () => {
		const filename = type === 'twl' ? '/data/twl06.txt' : '/data/sowpods.txt';
		return fetch(filename)
			.then(async (response) => {
				if (!response.ok) {
					throw new Error(`Failed to load dictionary: ${response.status}`);
				}
				return response.text();
			})
			.then((content) => {
				const byLength = new Map<number, Set<string>>();
				const words = content
					.split('\n')
					.map((word) => word.trim().toUpperCase())
					.filter((word) => word.length > 0);

				for (const word of words) {
					const length = word.length;
					if (!byLength.has(length)) {
						byLength.set(length, new Set());
					}
					byLength.get(length)!.add(word);
				}

				return byLength;
			});
	});
}

async function loadWordAuditorWords(
	length: number,
	wordCase: WordListCase = 'upper'
): Promise<Set<string>> {
	const file = getWordAuditorFile(length);
	if (!file) {
		return new Set();
	}

	const cacheKey = `${length}:${wordCase}`;
	return cachePromise(wordAuditorCache, cacheKey, () =>
		fetch(file)
			.then(async (response) => {
				if (!response.ok) {
					throw new Error(`Failed to load word list: ${response.status}`);
				}
				return response.json();
			})
			.then((data) => {
				const typedData = data as WordsData;
				if (!Array.isArray(typedData.words)) {
					throw new Error('Invalid WordAuditor word list format');
				}

				const filteredWords = typedData.words.filter((word) => word && word.length === length);
				return normalizeWords(filteredWords, wordCase);
			})
	);
}

export function getDictionaryLabel(dictionary: DictionaryType): string {
	if (dictionary === 'wordauditor') return 'Our Word List';
	if (dictionary === 'twl') return 'OWL2 (US Scrabble)';
	return 'SOWPODS (World Scrabble)';
}

export function supportsWordAuditorLength(length: number): boolean {
	return getWordAuditorFile(length) !== null;
}

export async function getWordsOfLengthClient(
	length: number,
	dictionary: DictionaryType = 'wordauditor',
	wordCase: WordListCase = 'upper'
): Promise<Set<string>> {
	if (dictionary === 'wordauditor') {
		return loadWordAuditorWords(length, wordCase);
	}

	const dict = await loadTextDictionary(dictionary);
	return dict.get(length) ?? new Set();
}

let commonRanksPromise: Promise<Map<string, number>> | null = null;

/** Frequency ranks from /common-words.txt (WL-JUNK); empty map on failure. */
function loadCommonRanks(): Promise<Map<string, number>> {
	if (!commonRanksPromise) {
		commonRanksPromise = fetch('/common-words.txt')
			.then((response) => (response.ok ? response.text() : ''))
			.then((content) => {
				const ranks = new Map<string, number>();
				for (const line of content.split('\n')) {
					const word = line.trim().toUpperCase();
					if (word && !ranks.has(word)) ranks.set(word, ranks.size);
				}
				return ranks;
			})
			.catch(() => new Map<string, number>());
	}
	return commonRanksPromise;
}

export async function getWordLadderIndexClient(
	length: number,
	dictionary: DictionaryType = 'wordauditor',
	wordCase: WordListCase = 'upper'
): Promise<WordLadderIndex> {
	const cacheKey = `${dictionary}:${length}:${wordCase}`;
	return cachePromise(indexCache, cacheKey, () =>
		Promise.all([getWordsOfLengthClient(length, dictionary, wordCase), loadCommonRanks()]).then(
			([words, commonRanks]) => {
				const ranks = new Map<string, number>();
				for (const word of words) {
					const rank = commonRanks.get(word.toUpperCase());
					if (rank !== undefined) ranks.set(word, rank);
				}
				return buildWordLadderIndex(words, ranks);
			}
		)
	);
}

export async function isValidWordClient(
	word: string,
	dictionary: DictionaryType = 'wordauditor'
): Promise<boolean> {
	const trimmedWord = word.trim();
	if (!trimmedWord) return false;

	const wordCase: WordListCase = dictionary === 'wordauditor' && trimmedWord === trimmedWord.toLowerCase()
		? 'lower'
		: 'upper';
	const words = await getWordsOfLengthClient(trimmedWord.length, dictionary, wordCase);
	return words.has(
		wordCase === 'upper' ? trimmedWord.toUpperCase() : trimmedWord.toLowerCase()
	);
}

export async function solveWordLadderClient(
	startWord: string,
	endWord: string,
	dictionary: DictionaryType = 'wordauditor',
	options: number | SolveWordLadderOptions = 10
): Promise<SolveWordLadderResult> {
	const start = startWord.trim();
	const end = endWord.trim();

	if (!start || !end || start.length !== end.length) {
		return {
			solutions: [],
			length: 0,
			shortestLength: 0,
			stepCounts: [],
			truncated: false
		};
	}

	const wordCase: WordListCase =
		dictionary === 'wordauditor' && start === start.toLowerCase() && end === end.toLowerCase()
			? 'lower'
			: 'upper';

	const normalizedStart = wordCase === 'upper' ? start.toUpperCase() : start.toLowerCase();
	const normalizedEnd = wordCase === 'upper' ? end.toUpperCase() : end.toLowerCase();
	const normalizedOptions: SolveWordLadderOptions =
		typeof options === 'number' ? { maxSolutions: options, mode: 'short' } : options;

	const index = await getWordLadderIndexClient(start.length, dictionary, wordCase);
	return solveWordLadderWithIndex(index, normalizedStart, normalizedEnd, normalizedOptions);
}

export type { SolveWordLadderOptions, SolveWordLadderResult, SolutionMode, WordLadderIndex };
