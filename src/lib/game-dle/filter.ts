import type { AttributeConfig, CharacterRecord, FeedbackState, GuessFeedback } from './types';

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
		return value.map((entry) => {
			if (entry === null || entry === undefined) {
				return 'None';
			}
			if (typeof entry === 'object') {
				const nameField = (entry as { name?: unknown }).name;
				return nameField ? String(nameField) : JSON.stringify(entry);
			}
			return String(entry);
		});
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
