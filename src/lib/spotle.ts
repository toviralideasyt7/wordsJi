import { format } from 'date-fns';

export const COUNTRY_NAMES: Record<string, string> = {
	us: 'United States',
	gb: 'United Kingdom',
	ca: 'Canada',
	au: 'Australia',
	de: 'Germany',
	fr: 'France',
	br: 'Brazil',
	mx: 'Mexico',
	es: 'Spain',
	it: 'Italy',
	jp: 'Japan',
	kr: 'South Korea',
	in: 'India',
	nl: 'Netherlands',
	se: 'Sweden',
	no: 'Norway',
	pr: 'Puerto Rico',
	co: 'Colombia',
	ar: 'Argentina',
	cl: 'Chile',
	bb: 'Barbados',
	tt: 'Trinidad and Tobago',
	jm: 'Jamaica',
	ie: 'Ireland',
	pl: 'Poland',
	be: 'Belgium',
	at: 'Austria',
	dk: 'Denmark',
	nz: 'New Zealand',
	ph: 'Philippines',
	ng: 'Nigeria',
	za: 'South Africa',
	is: 'Iceland',
	ro: 'Romania',
	cu: 'Cuba',
	do: 'Dominican Republic',
	ve: 'Venezuela',
	pa: 'Panama',
	gt: 'Guatemala',
	ht: 'Haiti',
	vg: 'British Virgin Islands',
	ma: 'Morocco',
	tr: 'Turkey',
	gr: 'Greece',
	pt: 'Portugal',
	cz: 'Czech Republic',
	hu: 'Hungary',
	fi: 'Finland'
};

export const GENDER_NAMES: Record<string, string> = {
	m: 'Male',
	f: 'Female',
	nb: 'Non-binary',
	x: 'Mixed',
	X: 'Mixed'
};

export type SpotleFeedback = 'green' | 'yellow' | 'gray';
export type SpotleArrowDirection = 'up' | 'down' | 'none';

export interface SpotleArtist {
	index: number;
	artist: string;
	country: string;
	genre: string;
	gender: string;
	group_size: number;
	debut_album_year: number;
	track_name?: string;
	uri?: string;
	image_uri?: string;
	song_uri?: string;
	song_image_uri?: string;
	embedded_track?: string;
}

export interface SpotleAnswer {
	date: string;
	dayNumber: number;
	artist: string;
	track?: string;
	image?: string;
	soundcloudUrl?: string;
}

export interface SpotleData {
	artists: SpotleArtist[];
	answers: SpotleAnswer[];
	metadata: {
		startDate: string;
		totalArtists: number;
		totalAnswers: number;
		lastSyncedAt?: string;
		source?: string;
	};
}

export interface SpotleGuessFeedback {
	listener_rank: SpotleFeedback;
	listener_arrow: SpotleArrowDirection;
	debut_album_year: SpotleFeedback;
	debut_arrow: SpotleArrowDirection;
	genre: SpotleFeedback;
	country: SpotleFeedback;
	group_size: SpotleFeedback;
	group_arrow: SpotleArrowDirection;
	gender: SpotleFeedback;
}

export interface SpotleGuess {
	artist: SpotleArtist;
	feedback: SpotleGuessFeedback;
}

export interface SpotleAttributeConfig {
	key: keyof SpotleGuessFeedback;
	label: string;
	shortLabel: string;
	getDisplayValue: (artist: SpotleArtist) => string;
	hasArrow?: boolean;
	arrowKey?: keyof SpotleGuessFeedback;
}

export const SPOTLE_ATTRIBUTES: SpotleAttributeConfig[] = [
	{
		key: 'listener_rank',
		label: 'Rank',
		shortLabel: 'Rank',
		getDisplayValue: (artist) => `#${artist.index + 1}`,
		hasArrow: true,
		arrowKey: 'listener_arrow'
	},
	{
		key: 'debut_album_year',
		label: 'Debut Year',
		shortLabel: 'Debut',
		getDisplayValue: (artist) => String(artist.debut_album_year),
		hasArrow: true,
		arrowKey: 'debut_arrow'
	},
	{
		key: 'genre',
		label: 'Genre',
		shortLabel: 'Genre',
		getDisplayValue: (artist) => artist.genre
	},
	{
		key: 'country',
		label: 'Country',
		shortLabel: 'Country',
		getDisplayValue: (artist) => COUNTRY_NAMES[artist.country] ?? artist.country.toUpperCase()
	},
	{
		key: 'group_size',
		label: 'Group Size',
		shortLabel: 'Size',
		getDisplayValue: (artist) => (artist.group_size === 1 ? 'Solo' : String(artist.group_size)),
		hasArrow: true,
		arrowKey: 'group_arrow'
	},
	{
		key: 'gender',
		label: 'Gender',
		shortLabel: 'Gender',
		getDisplayValue: (artist) => GENDER_NAMES[artist.gender] ?? artist.gender
	}
];

export function formatSpotleDate(date: Date): string {
	return format(date, 'yyyy-MM-dd');
}

export function parseSpotleDate(dateString: string): Date {
	return new Date(`${dateString}T12:00:00Z`);
}

export function getDefaultSpotleFeedback(): SpotleGuessFeedback {
	return {
		listener_rank: 'gray',
		listener_arrow: 'none',
		debut_album_year: 'gray',
		debut_arrow: 'none',
		genre: 'gray',
		country: 'gray',
		group_size: 'gray',
		group_arrow: 'none',
		gender: 'gray'
	};
}

// Country/genre/gender are single categorical values: the game has no
// "close" state for them that this dataset can reproduce (no related-genre
// or neighbouring-country mapping exists in the data), so yellow is not
// offered for those tiles instead of being entered and then ignored.
export const SPOTLE_CATEGORICAL_KEYS = ['country', 'genre', 'gender'] as const;

export function getNextSpotleFeedback(
	current: SpotleFeedback,
	key?: keyof SpotleGuessFeedback
): SpotleFeedback {
	const cycle: SpotleFeedback[] =
		key && (SPOTLE_CATEGORICAL_KEYS as readonly string[]).includes(key)
			? ['gray', 'green']
			: ['gray', 'green', 'yellow'];
	return cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'gray';
}

function spotleArtistDedupeKey(artist: SpotleArtist): string {
	// Key on the rank index alone: it is unique per artist in the source
	// pool. Attribute-keyed dedupe let TWICE survive twice (mangled copy
	// debut 2016 vs clean copy 2015), showing 1081 artists for 1080 ranks.
	return String(artist.index);
}

/**
 * The upstream pool contains duplicate rows for the same artist (same rank
 * index and attributes, one copy with a mangled name and no Spotify URI,
 * e.g. BLACKPINK / The Marias). Keep one row per artist, preferring the
 * complete, unmangled copy.
 */
/**
 * Display names with their proper diacritics. Upstream data stores
 * "Beyonce"; the artist is Beyoncé, and search is diacritic-insensitive
 * either way. Applied in dedupe so a data refresh cannot revert it.
 */
const SPOTLE_DISPLAY_NAMES: Record<string, string> = {
	Beyonce: 'Beyoncé'
};

export function dedupeSpotleArtists(artists: SpotleArtist[]): SpotleArtist[] {
	const byKey = new Map<string, SpotleArtist>();
	const quality = (artist: SpotleArtist) =>
		(artist.uri ? 2 : 0) + (/[\uFFFD?]/.test(artist.artist) ? 0 : 1);
	for (const artist of artists) {
		const key = spotleArtistDedupeKey(artist);
		const existing = byKey.get(key);
		if (!existing || quality(artist) > quality(existing)) {
			byKey.set(key, artist);
		}
	}
	return [...byKey.values()]
		.map((artist) =>
			SPOTLE_DISPLAY_NAMES[artist.artist]
				? { ...artist, artist: SPOTLE_DISPLAY_NAMES[artist.artist] }
				: artist
		)
		.sort((a, b) => a.index - b.index);
}

export function getNextSpotleArrow(current: SpotleArrowDirection): SpotleArrowDirection {
	const cycle: SpotleArrowDirection[] = ['none', 'up', 'down'];
	return cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'none';
}

export interface SpotleMatchOptions {
	/** Ignore listener-rank colour + arrow (rank data drifts over time). */
	ignoreRank?: boolean;
	/** Ignore debut-year colour + arrow. */
	ignoreDebut?: boolean;
}

export function matchesSpotleFeedback(
	artist: SpotleArtist,
	guess: SpotleGuess,
	options: SpotleMatchOptions = {}
): boolean {
	const feedback = guess.feedback;
	const guessedArtist = guess.artist;

	if (!options.ignoreRank && feedback.listener_rank === 'green' && artist.index !== guessedArtist.index) {
		return false;
	}
	if (!options.ignoreRank && feedback.listener_rank === 'yellow') {
		const diff = Math.abs(artist.index - guessedArtist.index);
		if (diff > 50 || diff === 0) {
			return false;
		}
	}
	if (!options.ignoreRank && feedback.listener_rank === 'gray') {
		if (Math.abs(artist.index - guessedArtist.index) <= 50) {
			return false;
		}
	}
	if (!options.ignoreRank && feedback.listener_arrow === 'up' && artist.index >= guessedArtist.index) {
		return false;
	}
	if (!options.ignoreRank && feedback.listener_arrow === 'down' && artist.index <= guessedArtist.index) {
		return false;
	}

	if (!options.ignoreDebut && feedback.debut_album_year === 'green' && artist.debut_album_year !== guessedArtist.debut_album_year) {
		return false;
	}
	if (!options.ignoreDebut && feedback.debut_album_year === 'yellow') {
		const diff = Math.abs(artist.debut_album_year - guessedArtist.debut_album_year);
		if (diff === 0 || diff > 5) {
			return false;
		}
	}
	if (!options.ignoreDebut && feedback.debut_album_year === 'gray') {
		if (Math.abs(artist.debut_album_year - guessedArtist.debut_album_year) <= 5) {
			return false;
		}
	}
	if (!options.ignoreDebut && feedback.debut_arrow === 'up' && artist.debut_album_year <= guessedArtist.debut_album_year) {
		return false;
	}
	if (!options.ignoreDebut && feedback.debut_arrow === 'down' && artist.debut_album_year >= guessedArtist.debut_album_year) {
		return false;
	}

	if (feedback.country === 'green' && artist.country !== guessedArtist.country) {
		return false;
	}
	if (feedback.country === 'gray' && artist.country === guessedArtist.country) {
		return false;
	}
	// Yellow is not offered for categorical tiles in the UI; if it is ever
	// present it still means close-but-not-equal, never "ignore this tile".
	if (feedback.country === 'yellow' && artist.country === guessedArtist.country) {
		return false;
	}
	if (feedback.genre === 'green' && artist.genre !== guessedArtist.genre) {
		return false;
	}
	if (feedback.genre === 'gray' && artist.genre === guessedArtist.genre) {
		return false;
	}
	// Yellow is not offered for categorical tiles in the UI; if it is ever
	// present it still means close-but-not-equal, never "ignore this tile".
	if (feedback.genre === 'yellow' && artist.genre === guessedArtist.genre) {
		return false;
	}
	if (feedback.gender === 'green' && artist.gender !== guessedArtist.gender) {
		return false;
	}
	if (feedback.gender === 'gray' && artist.gender === guessedArtist.gender) {
		return false;
	}
	// Yellow is not offered for categorical tiles in the UI; if it is ever
	// present it still means close-but-not-equal, never "ignore this tile".
	if (feedback.gender === 'yellow' && artist.gender === guessedArtist.gender) {
		return false;
	}

	if (feedback.group_size === 'green' && artist.group_size !== guessedArtist.group_size) {
		return false;
	}
	if (feedback.group_size === 'yellow') {
		const diff = Math.abs(artist.group_size - guessedArtist.group_size);
		if (diff === 0 || diff > 2) {
			return false;
		}
	}
	if (feedback.group_size === 'gray') {
		if (Math.abs(artist.group_size - guessedArtist.group_size) <= 2) {
			return false;
		}
	}
	if (feedback.group_arrow === 'up' && artist.group_size <= guessedArtist.group_size) {
		return false;
	}
	if (feedback.group_arrow === 'down' && artist.group_size >= guessedArtist.group_size) {
		return false;
	}

	return true;
}

export function filterSpotleCandidates(artists: SpotleArtist[], guesses: SpotleGuess[]): SpotleArtist[] {
	return dedupeSpotleArtists(artists).filter((artist) =>
		guesses.every((guess) => matchesSpotleFeedback(artist, guess))
	);
}

export interface SpotleFilterResult {
	candidates: SpotleArtist[];
	/** Which constraints were dropped to avoid a 0-candidate dead end. */
	relaxed: Array<'rank' | 'debut'>;
}

/**
 * Listener ranks drift as Spotify popularity moves (win-loop: Charlie
 * Puth #122 in the game vs #143 in this dataset, A Boogie #133 vs #119,
 * so the rank arrow eliminated the true answer). Strict filtering first;
 * on zero candidates, relax the rank constraint, then debut too, and
 * report what was relaxed so the UI can warn instead of dead-ending.
 */
export function filterSpotleCandidatesWithRelaxation(
	artists: SpotleArtist[],
	guesses: SpotleGuess[]
): SpotleFilterResult {
	const pool = dedupeSpotleArtists(artists);
	const guessed = new Set(guesses.map((guess) => guess.artist.index));
	const run = (options: SpotleMatchOptions) =>
		pool.filter(
			(artist) =>
				!guessed.has(artist.index) &&
				guesses.every((guess) => matchesSpotleFeedback(artist, guess, options))
		);

	const strict = run({});
	if (strict.length > 0 || guesses.length === 0) return { candidates: strict, relaxed: [] };

	const noRank = run({ ignoreRank: true });
	if (noRank.length > 0) return { candidates: noRank, relaxed: ['rank'] };

	return { candidates: run({ ignoreRank: true, ignoreDebut: true }), relaxed: ['rank', 'debut'] };
}
