import type { AttributeConfig, CharacterRecord, FeedbackState, GuessFeedback } from './types';

/**
 * Narutodle's original shows Kekkei Genkai by TYPE ("Nature
 * Transformation", "Body Enhancement", "Dôjutsu"), while solver data
 * also carries specific names (Haku = "Ice Release"). Comparing names
 * eliminated Orochimaru on a yellow/partial tile on 2027-01-02: Haku's
 * type intersects Orochimaru's types, his specific name does not
 * intersect Orochimaru's names. Map specifics to their type so array
 * partial/green/red semantics match the original's taxonomy whichever
 * field a record carries.
 */
const KEKKEI_GENKAI_TYPES: Record<string, string> = {
	'Boil Release': 'Nature Transformation',
	'Dust Release': 'Nature Transformation',
	'Explosion Release': 'Nature Transformation',
	'Ice Release': 'Nature Transformation',
	'Lava Release': 'Nature Transformation',
	'Magnet Release': 'Nature Transformation',
	'Storm Release': 'Nature Transformation',
	'Wood Release': 'Nature Transformation',
	"Jūgo's Clan's Kekkei Genkai": 'Body Enhancement',
	"Sakon and Ukon's Kekkei Genkai": 'Body Enhancement',
	Shikotsumyaku: 'Body Enhancement',
	Byakugan: 'Dôjutsu',
	'Eternal Mangekyō Sharingan': 'Dôjutsu',
	'Mangekyō Sharingan': 'Dôjutsu',
	'Rinne Sharingan': 'Dôjutsu',
	Rinnegan: 'Dôjutsu',
	Sharingan: 'Dôjutsu'
};

/**
 * Names as the original game knows them. Solver data calls the Fourth
 * Raikage "A (Fourth Raikage)"; narutodle.net only accepts "A", so the
 * solver must display/search the original's name or its suggestion
 * cannot be entered (2027-01-02 closest-match pick was rejected).
 */
const GAME_DLE_DISPLAY_NAMES: Record<string, string> = {
	'A (Fourth Raikage)': 'A'
};

export function displayGameDleName(name: string): string {
	return GAME_DLE_DISPLAY_NAMES[name] ?? name;
}

export function normalizeGameDleValue(
	value: unknown,
	attr: AttributeConfig
): string | number | string[] {
	if (value === null || value === undefined) {
		return attr.type === 'array' ? ['None'] : 'None';
	}

	if (Array.isArray(value)) {
		if (value.length === 0) {
			return ['None'];
		}
		const values = value.map((entry) => {
			if (entry === null || entry === undefined) {
				return 'None';
			}
			if (typeof entry === 'object') {
				// Kekkei Genkai objects carry both name and type; the
				// original compares types.
				const typeField = (entry as { type?: unknown }).type;
				if (attr.key.startsWith('kekkeiGenkai') && typeField) return String(typeField);
				const nameField = (entry as { name?: unknown }).name;
				return nameField ? String(nameField) : JSON.stringify(entry);
			}
			return String(entry);
		});
		if (attr.key.startsWith('kekkeiGenkai')) {
			return [...new Set(values.map((v) => KEKKEI_GENKAI_TYPES[v] ?? v))];
		}
		return values;
	}

	if (typeof value === 'number') {
		return value;
	}

	if (attr.key === 'release_date' && typeof value === 'string') {
		return value.split('-')[0] ?? value;
	}

	return String(value);
}

function toNumber(value: string | number | string[]): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}
	if (typeof value === 'string') {
		const parsed = Number.parseInt(value, 10);
		return Number.isNaN(parsed) ? null : parsed;
	}
	return null;
}

function setEqual(left: string[], right: string[]): boolean {
	const leftSet = new Set(left);
	const rightSet = new Set(right);
	return leftSet.size === rightSet.size && [...leftSet].every((value) => rightSet.has(value));
}

function intersects(left: string[], right: string[]): boolean {
	return left.some((value) => right.includes(value));
}

/**
 * Exact feedback consistency for one attribute.
 *
 * Array attributes: green = identical set, yellow (partial) = intersects
 * but is NOT the identical set, red = no intersection at all.
 * Numeric attributes: green = equal, yellow_up = candidate strictly
 * higher, yellow_down = candidate strictly lower, red = not equal.
 * A candidate with an unknown (missing) numeric value cannot reproduce
 * any entered numeric feedback, so it never survives a numeric clue.
 * Scalar attributes: green = equal, red/yellow = not equal (yellow has
 * no partial meaning for a single value and is not offered in the UI).
 */
export function matchesGameDleFeedback(
	attr: AttributeConfig,
	guessedRaw: unknown,
	candidateRaw: unknown,
	feedback: FeedbackState
): boolean {
	if (!feedback) return true;

	const guessedValue = normalizeGameDleValue(guessedRaw, attr);
	const candidateValue = normalizeGameDleValue(candidateRaw, attr);
	const isNumeric = attr.type === 'number' || attr.key === 'release_date';

	if (attr.type === 'array') {
		const guessed = guessedValue as string[];
		const candidate = candidateValue as string[];
		if (feedback === 'green') return setEqual(guessed, candidate);
		if (feedback === 'red') return !intersects(guessed, candidate);
		// yellow_up / yellow_down both mean "partial" for list attributes.
		return intersects(guessed, candidate) && !setEqual(guessed, candidate);
	}

	if (isNumeric) {
		const guessNumber = toNumber(guessedValue);
		const candidateNumber = toNumber(candidateValue);
		if (guessNumber === null || candidateNumber === null) return false;
		if (feedback === 'green') return candidateNumber === guessNumber;
		if (feedback === 'yellow_up') return candidateNumber > guessNumber;
		if (feedback === 'yellow_down') return candidateNumber < guessNumber;
		return candidateNumber !== guessNumber; // red
	}

	if (feedback === 'green') return candidateValue === guessedValue;
	return candidateValue !== guessedValue; // red or yellow: close-but-not-equal at minimum
}

export function filterGameDleCandidates(
	characters: CharacterRecord[],
	attributes: AttributeConfig[],
	guesses: GuessFeedback[]
): CharacterRecord[] {
	if (guesses.length === 0) return characters;
	return characters.filter((character) =>
		guesses.every((guess) =>
			attributes.every((attr) =>
				matchesGameDleFeedback(
					attr,
					guess.character[attr.key],
					character[attr.key],
					guess.feedback[attr.key] ?? null
				)
			)
		)
	);
}

export interface ClosestGameDleMatch {
	character: CharacterRecord;
	matched: number;
	total: number;
	failedLabels: string[];
}

export interface GameDleRelaxOption {
	key: string;
	label: string;
	candidateCount: number;
}

/**
 * Never dead-end on zero candidates (win-loop OnePiecedle: Ulti matched
 * every entered attribute green, was not the answer, and the solver
 * showed an empty list). Rank unguessed characters by how many entered
 * constraints they satisfy, and report which single attribute, if
 * relaxed, would restore candidates — that tile is the one to re-check
 * (misread colour, or data drift between solver and original).
 */
export function closestGameDleMatches(
	characters: CharacterRecord[],
	attributes: AttributeConfig[],
	guesses: GuessFeedback[],
	nameKey: string,
	limit = 8
): { matches: ClosestGameDleMatch[]; relaxOptions: GameDleRelaxOption[] } {
	const guessedNames = new Set(
		guesses.map((guess) => guess.character[nameKey]).filter((n): n is string => typeof n === 'string')
	);
	const entered = guesses.flatMap((guess) =>
		attributes
			.filter((attr) => guess.feedback[attr.key])
			.map((attr) => ({ guess, attr }))
	);
	const total = entered.length;

	const matches = characters
		.filter((character) => !guessedNames.has(String(character[nameKey] ?? '')))
		.map((character) => {
			const failedLabels: string[] = [];
			let matched = 0;
			for (const { guess, attr } of entered) {
				if (
					matchesGameDleFeedback(attr, guess.character[attr.key], character[attr.key], guess.feedback[attr.key] ?? null)
				) {
					matched += 1;
				} else if (!failedLabels.includes(attr.label)) {
					failedLabels.push(attr.label);
				}
			}
			return { character, matched, total, failedLabels };
		})
		.sort(
			(a, b) =>
				b.matched - a.matched ||
				String(a.character[nameKey] ?? '').localeCompare(String(b.character[nameKey] ?? ''))
		)
		.slice(0, limit);

	const relaxOptions = attributes
		.map((attr) => {
			const relaxedGuesses = guesses.map((guess) => ({
				...guess,
				feedback: { ...guess.feedback, [attr.key]: null }
			}));
			const candidateCount = filterGameDleCandidates(characters, attributes, relaxedGuesses).filter(
				(character) => !guessedNames.has(String(character[nameKey] ?? ''))
			).length;
			return { key: attr.key, label: attr.label, candidateCount };
		})
		.filter((option) => option.candidateCount > 0)
		.sort((a, b) => a.candidateCount - b.candidateCount);

	return { matches, relaxOptions };
}

function feedbackSignature(
	attributes: AttributeConfig[],
	guess: CharacterRecord,
	candidate: CharacterRecord
): string {
	return attributes
		.map((attr) => {
			const guessedValue = normalizeGameDleValue(guess[attr.key], attr);
			const candidateValue = normalizeGameDleValue(candidate[attr.key], attr);
			if (attr.type === 'array') {
				const guessed = guessedValue as string[];
				const cand = candidateValue as string[];
				if (setEqual(guessed, cand)) return 'g';
				return intersects(guessed, cand) ? 'y' : 'r';
			}
			if (attr.type === 'number' || attr.key === 'release_date') {
				const g = toNumber(guessedValue);
				const c = toNumber(candidateValue);
				if (g === null || c === null) return '?';
				return c === g ? 'g' : c > g ? 'u' : 'd';
			}
			return candidateValue === guessedValue ? 'g' : 'r';
		})
		.join('');
}

export interface GameDleSuggestion {
	character: CharacterRecord;
	entropy: number;
	expectedRemaining: number;
}

/**
 * Entropy best-guess at ANY pool size (previously null above 20
 * candidates, leaving narutodle's 38-candidate round with no
 * suggestion). Pools here are <= ~200, so full pairwise signature
 * partitioning is cheap; guess evaluation is capped at 200 regardless.
 */
export function suggestGameDleGuess(
	candidates: CharacterRecord[],
	attributes: AttributeConfig[]
): GameDleSuggestion | null {
	if (candidates.length === 0) return null;
	if (candidates.length === 1) {
		return { character: candidates[0], entropy: 0, expectedRemaining: 1 };
	}
	let best: GameDleSuggestion | null = null;
	for (const guess of candidates.slice(0, 200)) {
		const buckets = new Map<string, number>();
		for (const candidate of candidates) {
			const signature = feedbackSignature(attributes, guess, candidate);
			buckets.set(signature, (buckets.get(signature) ?? 0) + 1);
		}
		let entropy = 0;
		let expectedRemaining = 0;
		for (const size of buckets.values()) {
			const p = size / candidates.length;
			entropy -= p * Math.log2(p);
			expectedRemaining += p * size;
		}
		if (!best || entropy > best.entropy) {
			best = { character: guess, entropy, expectedRemaining };
		}
	}
	return best;
}
