import firstGuessResultsData from '../data/soundmap-first-guesses.json';
import type { Artist, AttributeFeedback, FeedbackType } from './types';
import { CONTINENTS, DEBUT_CLOSE_THRESHOLD, POPULARITY_CLOSE_THRESHOLD } from './types';

// Re-export types for convenience
export type { Artist, AttributeFeedback, FeedbackType, Guess } from './types';

interface FirstGuessScoreRow {
	name: string;
	twoGuesses: number | null;
	threeGuesses: number | null;
}

export interface FirstGuessRecommendation {
	artist: Artist;
	twoGuesses: number | null;
	threeGuesses: number | null;
}

const rankedFirstGuesses = firstGuessResultsData as FirstGuessScoreRow[];

/**
 * Calculate feedback for a guess compared to the target artist
 */
export function calculateFeedback(guess: Artist, target: Artist): AttributeFeedback {
  return {
    debut: getDebutFeedback(guess.debut, target.debut),
    popularity: getPopularityFeedback(guess.popularity, target.popularity),
    members: guess.members === target.members ? 'correct' : 'wrong',
    genre: guess.genre === target.genre ? 'correct' : 'wrong',
    country: getCountryFeedback(guess.country, target.country),
    gender: guess.gender === target.gender ? 'correct' : 'wrong',
  };
}

// Direction labels describe the GUESS relative to the answer:
// 'earlier' = the guess debuted earlier than the answer, 'later' = after it.
function getDebutFeedback(guess: number, target: number): FeedbackType {
  if (guess === target) return 'correct';
  const diff = Math.abs(guess - target);
  if (diff <= DEBUT_CLOSE_THRESHOLD) return 'close';
  return guess > target ? 'later' : 'earlier';
}

// 'higher' = the guess ranks higher (smaller rank number, more popular)
// than the answer; 'lower' = the guess ranks lower than the answer.
function getPopularityFeedback(guess: number, target: number): FeedbackType {
  if (guess === target) return 'correct';
  const diff = Math.abs(guess - target);
  if (diff <= POPULARITY_CLOSE_THRESHOLD) return 'close';
  return guess < target ? 'higher' : 'lower';
}

function getCountryFeedback(guess: string, target: string): FeedbackType {
  if (guess === target) return 'correct';
  const guessContinent = CONTINENTS[guess] || 'Unknown';
  const targetContinent = CONTINENTS[target] || 'Unknown';
  if (guessContinent === targetContinent && guessContinent !== 'Unknown') return 'close';
  return 'wrong';
}

/**
 * Check if an artist matches the given feedback
 */
export function matchesFeedback(artist: Artist, guess: Artist, feedback: AttributeFeedback): boolean {
  const actualFeedback = calculateFeedback(guess, artist);
  return (
    actualFeedback.debut === feedback.debut &&
    actualFeedback.popularity === feedback.popularity &&
    actualFeedback.members === feedback.members &&
    actualFeedback.genre === feedback.genre &&
    actualFeedback.country === feedback.country &&
    actualFeedback.gender === feedback.gender
  );
}

/**
 * Filter candidates based on all guesses
 */
export function filterCandidates(
  allArtists: Artist[],
  guesses: Array<{ artist: Artist; feedback: AttributeFeedback }>
): Artist[] {
  return allArtists.filter(candidate => 
    guesses.every(({ artist, feedback }) => matchesFeedback(candidate, artist, feedback))
  );
}

/**
 * Fast entropy scoring.
 *
 * The original implementation built a feedback object and a template-string
 * key for every (guess, candidate) pair and grouped them in a Map:
 * O(guesses x candidates) allocations, measured 1,604ms for one add-guess
 * on the live page (1,000 artists). The scoring below is exact — same
 * feedback semantics, same entropy — but encodes each feedback pattern as a
 * small integer and counts into a fixed Int32Array, with candidate fields
 * extracted once per findBestGuess call instead of per pair.
 *
 * On top of that, non-candidate "probe" guesses are capped (BatterUp
 * pattern): when the candidate pool is large, at most MAX_PROBE_GUESSES
 * probes are scored, picked by deterministic stride sampling (no
 * Math.random, so suggestions are stable between renders). Candidates are
 * always all scored, and a probe still has to beat the best candidate by
 * >0.2 entropy to be suggested, so the cap can only lose a marginally
 * better probe, never the best candidate.
 */
const MAX_PROBE_GUESSES = 240;
const PROBE_CAP_MIN_CANDIDATES = 40;
// debut(4) x popularity(4) x members(2) x genre(2) x country(3) x gender(2)
const PATTERN_COUNT = 4 * 4 * 2 * 2 * 3 * 2;

const continentCache = new WeakMap<Artist, string>();

function continentOf(artist: Artist): string {
	let continent = continentCache.get(artist);
	if (continent === undefined) {
		continent = CONTINENTS[artist.country] || 'Unknown';
		continentCache.set(artist, continent);
	}
	return continent;
}

interface EncodedCandidates {
	debut: number[];
	popularity: number[];
	members: Artist['members'][];
	genre: Artist['genre'][];
	country: string[];
	continent: string[];
	gender: Artist['gender'][];
	length: number;
}

function encodeCandidates(candidates: Artist[]): EncodedCandidates {
	const length = candidates.length;
	const encoded: EncodedCandidates = {
		debut: new Array(length),
		popularity: new Array(length),
		members: new Array(length),
		genre: new Array(length),
		country: new Array(length),
		continent: new Array(length),
		gender: new Array(length),
		length
	};
	for (let i = 0; i < length; i++) {
		const candidate = candidates[i];
		encoded.debut[i] = candidate.debut;
		encoded.popularity[i] = candidate.popularity;
		encoded.members[i] = candidate.members;
		encoded.genre[i] = candidate.genre;
		encoded.country[i] = candidate.country;
		encoded.continent[i] = continentOf(candidate);
		encoded.gender[i] = candidate.gender;
	}
	return encoded;
}

function scoreAgainstEncoded(guess: Artist, encoded: EncodedCandidates): number {
	const total = encoded.length;
	if (total <= 1) return 0;

	const counts = new Int32Array(PATTERN_COUNT);
	const guessContinent = continentOf(guess);

	for (let i = 0; i < total; i++) {
		// debut: 0 correct, 1 close, 2 later (guess after target), 3 earlier
		const debutDiff = guess.debut - encoded.debut[i];
		const debut =
			debutDiff === 0 ? 0 : Math.abs(debutDiff) <= DEBUT_CLOSE_THRESHOLD ? 1 : debutDiff > 0 ? 2 : 3;
		// popularity: 0 correct, 1 close, 2 higher (guess rank < target), 3 lower
		const popularityDiff = guess.popularity - encoded.popularity[i];
		const popularity =
			popularityDiff === 0
				? 0
				: Math.abs(popularityDiff) <= POPULARITY_CLOSE_THRESHOLD
					? 1
					: popularityDiff < 0
						? 2
						: 3;
		const members = guess.members === encoded.members[i] ? 0 : 1;
		const genre = guess.genre === encoded.genre[i] ? 0 : 1;
		// country: 0 correct, 1 close (same continent), 2 wrong
		const country =
			guess.country === encoded.country[i]
				? 0
				: guessContinent === encoded.continent[i] && guessContinent !== 'Unknown'
					? 1
					: 2;
		const gender = guess.gender === encoded.gender[i] ? 0 : 1;

		counts[((((debut * 4 + popularity) * 2 + members) * 2 + genre) * 3 + country) * 2 + gender]++;
	}

	let entropy = 0;
	for (let i = 0; i < PATTERN_COUNT; i++) {
		const count = counts[i];
		if (count > 0) {
			const probability = count / total;
			entropy -= probability * Math.log2(probability);
		}
	}
	return entropy;
}

/**
 * Calculate entropy-based score for a guess
 * Higher score = better guess (eliminates more possibilities on average)
 */
export function calculateGuessScore(guess: Artist, candidates: Artist[]): number {
	if (candidates.length <= 1) return 0;
	return scoreAgainstEncoded(guess, encodeCandidates(candidates));
}

/**
 * Deterministic stride sample of at most `limit` items, evenly spaced over
 * the input so the probe pool keeps covering the whole artist list.
 */
function strideSample<T>(items: T[], limit: number): T[] {
	if (items.length <= limit) return items;
	const sampled: T[] = new Array(limit);
	const step = items.length / limit;
	for (let i = 0; i < limit; i++) {
		sampled[i] = items[Math.floor(i * step)];
	}
	return sampled;
}

/**
 * Find the best next guess using entropy-based algorithm
 */
export function findBestGuess(
  allArtists: Artist[],
  candidates: Artist[],
  previousGuesses: string[]
): Artist | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const previous = new Set(previousGuesses);
  const candidateSet = new Set(candidates);
  const encoded = encodeCandidates(candidates);

  // Find the guess with highest entropy score
  let bestGuess: Artist | null = null;
  let bestScore = -Infinity;

  // Prioritize candidates (to potentially win immediately). All candidates
  // are always scored exactly.
  for (const candidate of candidates) {
    if (!previous.has(candidate.name)) {
      const score = scoreAgainstEncoded(candidate, encoded);
      // Add small bonus for being a potential answer
      const adjustedScore = score + 0.1;
      if (adjustedScore > bestScore) {
        bestScore = adjustedScore;
        bestGuess = candidate;
      }
    }
  }

  // Also check non-candidates for potentially better information gain,
  // capped by deterministic stride sampling when the pool is large.
  let probes = allArtists.filter(
    (artist) => !previous.has(artist.name) && !candidateSet.has(artist)
  );
  if (candidates.length > PROBE_CAP_MIN_CANDIDATES) {
    probes = strideSample(probes, MAX_PROBE_GUESSES);
  }
  for (const artist of probes) {
    const score = scoreAgainstEncoded(artist, encoded);
    if (score > bestScore + 0.2) { // Require significant improvement over candidates
      bestScore = score;
      bestGuess = artist;
    }
  }

  return bestGuess;
}

/**
 * Get recommended first guesses (pre-computed for efficiency)
 * These are loaded from the pre-ranked first-guess results dataset
 */
export function getRecommendedFirstGuesses(
	allArtists: Artist[],
	limit: number = 5
): FirstGuessRecommendation[] {
	const artistByName = new Map(allArtists.map((artist) => [artist.name.toLowerCase(), artist]));

	return rankedFirstGuesses
		.map((entry) => {
			const artist = artistByName.get(entry.name.toLowerCase());
			if (!artist) return null;

			return {
				artist,
				twoGuesses: entry.twoGuesses,
				threeGuesses: entry.threeGuesses
			};
		})
		.filter((entry): entry is FirstGuessRecommendation => entry !== null)
		.slice(0, limit);
}
