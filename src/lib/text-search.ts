/**
 * Diacritic-insensitive search normalization: "Cote" must find
 * "Côte d'Ivoire" and "Beyonce" must find "Beyoncé". NFKD splits
 * accented letters into base + combining marks, which are stripped.
 * Apostrophe variants are folded so "d'ivoire" typed with a straight
 * quote still matches a curly one (and vice versa).
 */
export function normalizeSearchText(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[\u2018\u2019\u02bc]/g, "'")
		.toLowerCase()
		.trim();
}

export function matchesSearchText(haystack: string, query: string): boolean {
	const normalizedQuery = normalizeSearchText(query);
	if (!normalizedQuery) return false;
	return normalizeSearchText(haystack).includes(normalizedQuery);
}
