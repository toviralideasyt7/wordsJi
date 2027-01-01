/**
 * Waffle board paste parsing (WF-PASTE: pasting a 21-letter string
 * used to fill only the first cell). Accepts:
 * - 21 letters in cell order ("BLROEEEGEDTOUEHCEATZR"), optionally
 *   spaced / comma-separated / split across lines;
 * - a 5x5 grid (25 cells, holes as space/./_/# or any letters in the
 *   hole positions, which are ignored);
 * - a partial string, filled from `startCell` onward.
 * Returns the 21 cell letters ('' for unfilled), or null when the
 * paste contains no letters.
 */
export const WAFFLE_PLAYABLE_25 = [
	0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14, 15, 17, 19, 20, 21, 22, 23, 24
];

export function parseWafflePaste(text: string, startCell = 0): string[] | null {
	const lines = text.split(/\r?\n/).filter((line) => /[a-zA-Z]/.test(line));
	if (!lines.length) return null;

	// 5 rows that look like a 5x5 grid (holes marked or spaced cells).
	if (lines.length === 5) {
		const rows = lines.map((line) => {
			const spaced = line.trim().split(/[\s,|]+/).filter(Boolean);
			if (spaced.length === 5 && spaced.every((token) => token.length === 1)) {
				return spaced.map((token) => (/^[a-zA-Z]$/.test(token) ? token.toUpperCase() : ''));
			}
			const compact = line.replace(/[\s,|]+/g, '');
			if (compact.length === 5) {
				return compact
					.split('')
					.map((char) => (/^[a-zA-Z]$/.test(char) ? char.toUpperCase() : ''));
			}
			return null;
		});
		if (rows.every((row) => row !== null)) {
			const flat25 = rows.flat() as string[];
			const cells = WAFFLE_PLAYABLE_25.map((index) => flat25[index] ?? '');
			return cells.some(Boolean) ? cells : null;
		}
	}

	const letters = text.toUpperCase().replace(/[^A-Z]/g, '').split('');
	if (!letters.length) return null;

	// A full 25-letter string is a 5x5 grid including hole positions.
	if (letters.length === 25 && startCell === 0) {
		return WAFFLE_PLAYABLE_25.map((index) => letters[index]);
	}

	const cells = Array(21).fill('');
	letters.slice(0, 21 - startCell).forEach((letter, offset) => {
		cells[startCell + offset] = letter;
	});
	return cells;
}
