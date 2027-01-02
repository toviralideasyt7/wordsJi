import { describe, expect, it } from 'vitest';

import { filterCountriesByHints, getAllCountries, type CountryHint } from './countryle';
import { solveWorldle } from './worldle/logic';
import { matchesSearchText } from './text-search';
import type { WorldleCountry } from './worldle/types';
import worldleCountries from './data/worldle/countries.json';
import {
	dedupeSpotleArtists,
	filterSpotleCandidates,
	filterSpotleCandidatesWithRelaxation,
	getDefaultSpotleFeedback,
	getNextSpotleFeedback,
	type SpotleArtist
} from './spotle';
import {
	compareGuess,
	filterPlayers,
	filterPlayersByGuesses,
	type Player
} from './batterup/solver';
import { filterCharacters, recomputeMarveldle } from './marveldle/solver';
import {
	cycleTileColor,
	getComicsTiles,
	type CharacterData,
	type TileColor
} from './marveldle/types';
import marvelComics from './data/marveldle-comics.json';
import marvelMcu from './data/marveldle-mcu.json';
import { GAME_SOLVER_CONFIGS } from './game-dle/config';
import { closestGameDleMatches, displayGameDleName, filterGameDleCandidates, matchesGameDleFeedback, suggestGameDleGuess } from './game-dle/filter';
import type { CharacterRecord, FeedbackState } from './game-dle/types';
import { calculateFeedback, filterCandidates } from './soundmap/algorithm';
import type { Artist } from './soundmap/types';

describe('worldle distance tolerance + exact direction', () => {
	it('France -> Hong Kong (original 9785km E 51%): true answer kept, ranked first', () => {
		// Win-loop blocker: solver haversine France->Hong Kong is 9774km,
		// 11km off the original's centroid distance; exact filter gave 0.
		const countries = worldleCountries as WorldleCountry[];
		const france = countries.find((c) => c.name === 'France')!;
		const results = solveWorldle(
			countries,
			[{ country: france, distance: 9785, direction: 'E', proximity: 51 }],
			Number.POSITIVE_INFINITY
		);
		expect(results.length).toBeGreaterThan(0);
		expect(results.length).toBeLessThanOrEqual(10);
		expect(results[0].country.name).toBe('Hong Kong');
	});

	it('France -> Estonia (2051km NE): Estonia first, adjacent-sector Belarus still out', () => {
		const countries = worldleCountries as WorldleCountry[];
		const france = countries.find((c) => c.name === 'France')!;
		const results = solveWorldle(
			countries,
			[{ country: france, distance: 2051, direction: 'NE', proximity: 90 }],
			Number.POSITIVE_INFINITY
		);
		expect(results[0].country.name).toBe('Estonia');
		expect(results.map((r) => r.country.name)).not.toContain('Belarus');
	});

	it('diacritic-insensitive search: "Cote" finds Côte d’Ivoire, "Beyonce" finds Beyoncé', () => {
		expect(matchesSearchText("Côte d'Ivoire", 'Cote')).toBe(true);
		expect(matchesSearchText('Beyoncé', 'Beyonce')).toBe(true);
		expect(matchesSearchText("Côte d'Ivoire", "cote d'ivoire")).toBe(true);
		expect(matchesSearchText('France', 'Cote')).toBe(false);
	});
});

describe('countryle exact direction sector (France -> Djibouti, SE)', () => {
	it('keeps Djibouti, drops adjacent-sector Score-90 countries, total 26', () => {
		const countries = getAllCountries();
		const france = countries.find((c) => c.country === 'France')!;
		const hint: CountryHint = {
			id: 'france',
			country: france,
			hemisphereDiff: 'EQUAL',
			continentHit: false,
			avgTemperatureDiff: 'MORE',
			populationDiff: 'LESS',
			coordinatesDiff: 'SE'
		};
		const names = filterCountriesByHints(countries, [hint]).map((r) => r.country.country);
		expect(names).toContain('Djibouti');
		for (const inconsistent of ['Algeria', 'Benin', 'Burkina Faso', 'Cambodia', 'France']) {
			expect(names).not.toContain(inconsistent);
		}
		expect(names).toHaveLength(26);
		// Ranked as next guesses by entropy, not alphabetically (Bahrain
		// was first purely by name in the win-loop).
		const ranked = filterCountriesByHints(countries, [hint]);
		const scores = ranked.map((r) => r.score);
		expect(scores).toEqual([...scores].sort((a, b) => b - a));
		expect(ranked[0].score).toBeGreaterThan(ranked[ranked.length - 1].score);
	});
});

function gameDleCase(
	game: keyof typeof GAME_SOLVER_CONFIGS,
	guess: CharacterRecord,
	candidates: CharacterRecord[],
	feedback: Record<string, FeedbackState>
): string[] {
	const config = GAME_SOLVER_CONFIGS[game];
	return filterGameDleCandidates(candidates, config.attributes, [
		{ character: guess, feedback, collapsed: false }
	]).map((c) => String(c[config.nameKey]));
}

describe('game-dle array attributes: green=set-equal, yellow=intersects-not-equal, red=disjoint', () => {
	it('loldle Veigar -> Galio: Ekko (positions superset) is out under green', () => {
		const veigar = {
			championName: 'Veigar', gender: 'Male', positions: ['Middle'], species: ['Yordle'],
			resource: 'Mana', range_type: ['Ranged'], regions: ['Runeterra', 'Bandle City', 'Shadow Isles'],
			release_date: '2009-07-24'
		};
		const galio = {
			championName: 'Galio', gender: 'Male', positions: ['Middle'], species: ['Golem'],
			resource: 'Mana', range_type: ['Melee'], regions: ['Demacia'], release_date: '2010-08-10'
		};
		const ekko = {
			championName: 'Ekko', gender: 'Male', positions: ['Jungle', 'Middle'], species: ['Human'],
			resource: 'Mana', range_type: ['Melee'], regions: ['Zaun'], release_date: '2015-05-29'
		};
		const names = gameDleCase('loldle', veigar, [veigar, galio, ekko], {
			gender: 'green', positions: 'green', species: 'red', resource: 'green',
			range_type: 'red', regions: 'red', release_date: 'yellow_up'
		});
		expect(names).toEqual(['Galio']);
	});

	it('dotadle Crystal Maiden -> Mirana: Windranger lane superset is out under green', () => {
		const cm = {
			championName: 'Crystal Maiden', gender: 'Female', attribute: 'Intelligence',
			lane: ['Support', 'Hard Support'], rangeType: ['Ranged'], species: ['Human'],
			complexity: 'Easy', releaseYear: 2004
		};
		const mirana = { ...cm, championName: 'Mirana', attribute: 'Agility', complexity: 'Medium', releaseYear: 2006 };
		const windranger = {
			...cm, championName: 'Windranger', attribute: 'Universal',
			lane: ['Midlane', 'Offlane', 'Support'], complexity: 'Medium', releaseYear: 2008
		};
		const names = gameDleCase('dotadle', cm, [cm, mirana, windranger], {
			gender: 'green', attribute: 'red', lane: 'green', rangeType: 'green',
			species: 'green', complexity: 'red', releaseYear: 'yellow_up'
		});
		expect(names).toEqual(['Mirana']);
	});

	it('narutodle Haku -> Sasori: identical jutsu-type set is out under yellow (partial)', () => {
		const haku = {
			championName: 'Haku', gender: 'Male', affiliations: ['Kiri'],
			jutsusTypes: ['Ninjutsu'], kekkeiGenkais: [{ name: 'Ice Release' }],
			natureTypes: ['Wind', 'Water'], classifications: ['Mercenary Ninja'], debut: 15
		};
		const sasori = {
			championName: 'Sasori', gender: 'Male', affiliations: ['Suna', 'Akatsuki'],
			jutsusTypes: ['Ninjutsu', 'Puppetry'], kekkeiGenkais: [{ name: 'None' }],
			natureTypes: ['None'], classifications: ['Missing-nin'], debut: 247
		};
		const indra = {
			championName: 'Indra Otsutsuki', gender: 'Male', affiliations: ['None'],
			jutsusTypes: ['Ninjutsu'], kekkeiGenkais: [{ name: 'Sharingan' }],
			natureTypes: ['Fire', 'Lightning'], classifications: ['None'], debut: 462
		};
		const names = gameDleCase('narutodle', haku, [haku, sasori, indra], {
			gender: 'green', affiliations: 'red', jutsusTypes: 'yellow_up',
			debut: 'yellow_up', natureTypes: 'red'
		});
		expect(names).toEqual(['Sasori']);
	});

	it('onepiecedle Luffy -> Kuzan: identical haki set is out under yellow (partial)', () => {
		const luffy = {
			championName: 'Monkey D. Luffy', gender: 'Male', affiliation: 'Straw Hat Pirates',
			origin: 'East Blue', status: 'Alive', height: 174, bounty: 3000000000, debut: 1,
			haki: ['Conqueror', 'Observation', 'Armament'], devilFruitType: 'Paramecia'
		};
		const kuzan = {
			championName: 'Kuzan', gender: 'Male', affiliation: 'Blackbeard Pirates',
			origin: 'South Blue', status: 'Alive', height: 298, bounty: 0, debut: 303,
			haki: ['Observation', 'Armament'], devilFruitType: 'Logia'
		};
		const rayleigh = {
			championName: 'Silvers Rayleigh', gender: 'Male', affiliation: 'Roger Pirates',
			origin: 'Unknown', status: 'Alive', height: 188, bounty: 0, debut: 19,
			haki: ['Conqueror', 'Observation', 'Armament'], devilFruitType: 'None'
		};
		const names = gameDleCase('onepiecedle', luffy, [luffy, kuzan, rayleigh], {
			gender: 'green', affiliation: 'red', origin: 'red',
			height: 'yellow_up', bounty: 'yellow_down', debut: 'yellow_up',
			haki: 'yellow_up', devilFruitType: 'red'
		});
		expect(names).toEqual(['Kuzan']);
	});

	it('pokedle Exeggcute -> Wigglytuff: Mr-mime colour superset is out under green', () => {
		const exeggcute = {
			championName: 'Exeggcute', type1: 'Grass', type2: 'Psychic', habitat: 'Forest',
			color: ['Pink'], evolutionStage: 1, height: 4, weight: 25
		};
		const wigglytuff = {
			championName: 'Wigglytuff', type1: 'Normal', type2: 'None', habitat: 'Grassland',
			color: ['Pink'], evolutionStage: 3, height: 10, weight: 120
		};
		const mrMime = {
			championName: 'Mr-mime', type1: 'Psychic', type2: 'None', habitat: 'Urban',
			color: ['Pink', 'White'], evolutionStage: 2, height: 13, weight: 545
		};
		const names = gameDleCase('pokedle', exeggcute, [exeggcute, wigglytuff, mrMime], {
			type1: 'red', type2: 'red', habitat: 'red', color: 'green',
			evolutionStage: 'yellow_up', height: 'yellow_up', weight: 'yellow_up'
		});
		expect(names).toEqual(['Wigglytuff']);
	});

	it('smashdle Mario -> Young Link: Ness identical species set is out under yellow', () => {
		const mario = {
			championName: 'Mario', gender: 'Male', species: ['Human'],
			universe: ['Mario'], weight: 98
		};
		const youngLink = {
			championName: 'Young Link', gender: 'Male', species: ['Human', 'Hylian'],
			universe: ['The Legend of Zelda'], weight: 88
		};
		const ness = {
			championName: 'Ness', gender: 'Male', species: ['Human'],
			universe: ['EarthBound'], weight: 94
		};
		const names = gameDleCase('smashdle', mario, [mario, youngLink, ness], {
			gender: 'green', species: 'yellow_up', universe: 'red', weight: 'yellow_down'
		});
		expect(names).toEqual(['Young Link']);
	});

	it('config attribute sets match the originals (no unenterable tiles)', () => {
		const labels = (game: keyof typeof GAME_SOLVER_CONFIGS) =>
			GAME_SOLVER_CONFIGS[game].attributes.map((attr) => attr.label);
		expect(labels('smashdle')).toEqual(['Gender', 'Species', 'Universe', 'Weight']);
		expect(labels('narutodle')).toEqual([
			'Gender', 'Affiliations', 'Jutsu Types', 'Kekkei Genkai',
			'Nature Types', 'Attributes', 'Debut Arc (chapter)'
		]);
		expect(labels('onepiecedle')).toEqual([
			'Gender', 'Affiliation', 'Devil Fruit', 'Haki', 'Last Bounty',
			'Height', 'Origin', 'First arc (debut chapter)'
		]);
	});

	it('zero candidates: closest matches + relax option, never a dead end (Ulti case)', () => {
		const config = GAME_SOLVER_CONFIGS.onepiecedle;
		const ulti = {
			championName: 'Ulti', gender: 'Female', affiliation: 'Beasts Pirates',
			devilFruitType: 'Zoan', haki: ['Observation', 'Armament'],
			bounty: 400000000, height: 173, origin: 'Grand Line', debut: 977
		};
		const nearTwin = { ...ulti, championName: 'Near Twin', height: 170, debut: 900 };
		const far = {
			championName: 'Far', gender: 'Male', affiliation: 'Marines',
			devilFruitType: 'Logia', haki: ['None'], bounty: 0, height: 300,
			origin: 'North Blue', debut: 100
		};
		const feedback: Record<string, FeedbackState> = {
			gender: 'green', affiliation: 'green', haki: 'green',
			bounty: 'green', height: 'green', origin: 'green'
		};
		const guesses = [{ character: ulti, feedback, collapsed: false }];
		// Ulti herself is guessed, Near Twin fails height: strict = 0.
		expect(filterGameDleCandidates([ulti, nearTwin, far], config.attributes, guesses)
			.filter((c) => c.championName !== 'Ulti')).toEqual([]);
		const { matches, relaxOptions } = closestGameDleMatches(
			[ulti, nearTwin, far], config.attributes, guesses, config.nameKey
		);
		expect(matches[0].character.championName).toBe('Near Twin');
		expect(matches[0].matched).toBe(5);
		expect(matches[0].failedLabels).toEqual(['Height']);
		expect(relaxOptions[0]).toMatchObject({ key: 'height', candidateCount: 1 });
	});

	it('entropy suggestion exists above 20 candidates (narutodle 38 round)', () => {
		const config = GAME_SOLVER_CONFIGS.narutodle;
		const pool = Array.from({ length: 38 }, (_, i) => ({
			championName: `Ninja ${i}`,
			gender: i % 2 ? 'Female' : 'Male',
			affiliations: [['Konoha'], ['Suna'], ['Kiri'], ['Akatsuki']][i % 4],
			jutsusTypes: [['Ninjutsu'], ['Taijutsu'], ['Genjutsu']][i % 3],
			kekkeiGenkais: [{ name: i % 5 ? 'None' : 'Sharingan' }],
			natureTypes: [['Fire'], ['Water'], ['Wind'], ['Earth'], ['Lightning']][i % 5],
			classifications: [['None'], ['Missing-nin'], ['Sage']][i % 3],
			debut: i * 10
		}));
		const suggestion = suggestGameDleGuess(pool, config.attributes);
		expect(suggestion).not.toBeNull();
		expect(suggestion!.entropy).toBeGreaterThan(2);
		expect(suggestion!.expectedRemaining).toBeLessThan(38);
	});
});

describe('marveldle miss (none) tiles enterable and filtering', () => {
	it('cycle reaches miss before exact, and untouched is distinct', () => {
		const tiles = getComicsTiles({
			id: 'x', name: 'X', gender: 'Male', type: 'Hero', species: ['Human'],
			powerTypes: ['Flight'], origin: 'Earth', keywords: [], apparitionYear: 1963
		});
		const species = tiles.find((t) => t.key === 'species')!;
		expect(species.color).toBe('unset');
		expect(cycleTileColor(species)).toBe('none');
		expect(cycleTileColor({ ...species, color: 'none' })).toBe('exact');
		expect(cycleTileColor({ ...species, color: 'exact' })).toBe('partial');
		const gender = tiles.find((t) => t.key === 'gender')!;
		expect(cycleTileColor({ ...gender, color: 'none' })).toBe('exact');
		expect(cycleTileColor({ ...gender, color: 'exact' })).toBe('unset');
	});

	it('Iron Man + Doctor Doom vs Master Mold leaves exactly the 5 consistent', () => {
		const pool = marvelComics as CharacterData[];
		const byName = (name: string) => pool.find((c) => c.name === name)!;
		const entry = (name: string, colors: Record<string, TileColor>) => ({
			character: byName(name),
			tiles: getComicsTiles(byName(name)).map((t) => ({ ...t, color: colors[t.key] ?? 'unset' }))
		});
		const guesses = [
			entry('Iron Man', {
				gender: 'exact', type: 'none', species: 'none',
				powerTypes: 'partial', origin: 'exact', apparitionYear: 'upper'
			}),
			entry('Doctor Doom', {
				gender: 'exact', type: 'exact', species: 'none',
				powerTypes: 'partial', origin: 'exact', apparitionYear: 'upper'
			})
		];
		const remaining = filterCharacters(pool, guesses, guesses.map((g) => g.character.id));
		expect(remaining.map((c) => c.name).sort()).toEqual(
			['Arnim Zola', 'Bastion', 'Master Mold', 'Nimrod', 'Ultron'].sort()
		);
		// Removing the second guess recomputes from the full pool.
		const afterRemove = recomputeMarveldle(pool, [guesses[0]]);
		expect(afterRemove.remaining.map((c) => c.name)).toContain('Master Mold');
		expect(afterRemove.remaining.length).toBeGreaterThan(remaining.length);
	});

	it('MCU pool contains Leapfrog with answer-page attributes', () => {
		const pool = marvelMcu as CharacterData[];
		const leapfrog = pool.find((c) => c.name === 'Leapfrog');
		expect(leapfrog).toMatchObject({
			id: 'leapfrog', gender: 'Male', type: 'Vigilante',
			species: ['Human'], powerTypes: ['Flight'], origin: 'Earth'
		});
	});
});

describe('batterup yellow means close-but-not-equal', () => {
	const player = (over: Partial<Player>): Player => ({
		player_name: 'P', player_id: '0', team_name: 'Angels', born: 'USA',
		birth_date: '1991-08-07', position: ['RF'], debut: 2011, jersey_number: 27, ...over
	});
	it('exact age / exact jersey are out under yellow; remove-guess restores pool', () => {
		const guess = player({ player_name: 'Guess', player_id: '1' });
		const exactAge = player({ player_name: 'ExactAge', player_id: '2', team_name: 'White Sox', jersey_number: 34 });
		const closeAge = player({
			player_name: 'CloseAge', player_id: '3', team_name: 'Yankees',
			birth_date: '1992-08-07', jersey_number: 99
		});
		const result = compareGuess(guess, closeAge);
		expect(result.age).toBe('yellow');
		const pool = [guess, exactAge, closeAge];
		expect(filterPlayers(pool, guess, result).map((p) => p.player_name)).toEqual(['CloseAge']);
		// Yellow jersey: same tens digit but not the exact number.
		const jerseyYellow = { ...result, jersey: 'yellow' as const, age: 'green' as const };
		const sameTens = player({ player_name: 'SameTens', player_id: '4', team_name: 'Yankees', jersey_number: 24 });
		expect(
			filterPlayers([guess, exactAge, sameTens], guess, jerseyYellow).map((p) => p.player_name)
		).toEqual(['SameTens']);
		// Recompute-from-guesses: removing the only guess restores everyone.
		expect(filterPlayersByGuesses(pool, [{ guess, result }])).toHaveLength(1);
		expect(filterPlayersByGuesses(pool, [])).toHaveLength(3);
	});
});

describe('spotle categorical yellow + duplicate artists', () => {
	const artist = (over: Partial<SpotleArtist>): SpotleArtist => ({
		index: 0, artist: 'A', country: 'gb', genre: 'Rock', gender: 'm',
		group_size: 4, debut_album_year: 1963, ...over
	});
	it('yellow is not offered for country/genre/gender and never ignored if present', () => {
		expect(getNextSpotleFeedback('gray', 'country')).toBe('green');
		expect(getNextSpotleFeedback('green', 'genre')).toBe('gray');
		expect(getNextSpotleFeedback('green', 'gender')).toBe('gray');
		expect(getNextSpotleFeedback('green', 'listener_rank')).toBe('yellow');

		const guess = artist({ artist: 'The Beatles', index: 10 });
		const sameCountry = artist({ artist: 'SameCountry', index: 500 });
		const otherCountry = artist({ artist: 'OtherCountry', index: 501, country: 'se' });
		const feedback = { ...getDefaultSpotleFeedback(), country: 'yellow' as const };
		const names = filterSpotleCandidates([sameCountry, otherCountry], [{ artist: guess, feedback }])
			.map((a) => a.artist);
		expect(names).not.toContain('SameCountry');
	});

	it('rank drift: A Boogie yellow/up no longer eliminates Charlie Puth (relax-on-zero)', () => {
		// Win-loop: game ranks A Boogie #133 / Charlie #122 (arrow up =
		// answer more popular); dataset ranks them #119 / #143, so the
		// strict arrow filter gave 0 candidates.
		const aBoogie = artist({
			artist: 'A Boogie Wit da Hoodie', index: 118, country: 'us', genre: 'Hip Hop',
			gender: 'm', group_size: 1, debut_album_year: 2016
		});
		const charlie = artist({
			artist: 'Charlie Puth', index: 142, country: 'us', genre: 'Pop',
			gender: 'm', group_size: 1, debut_album_year: 2016
		});
		const feedback = {
			...getDefaultSpotleFeedback(),
			listener_rank: 'yellow' as const, listener_arrow: 'up' as const,
			debut_album_year: 'green' as const, genre: 'gray' as const,
			country: 'green' as const, group_size: 'green' as const, gender: 'green' as const
		};
		expect(filterSpotleCandidates([aBoogie, charlie], [{ artist: aBoogie, feedback }])
			.map((a) => a.artist)).not.toContain('Charlie Puth');
		const result = filterSpotleCandidatesWithRelaxation([aBoogie, charlie], [
			{ artist: aBoogie, feedback }
		]);
		expect(result.relaxed).toEqual(['rank']);
		expect(result.candidates.map((a) => a.artist)).toEqual(['Charlie Puth']);
	});

	it('dedupes same-rank rows even when attributes differ (TWICE debut 2015 vs 2016)', () => {
		const mangled = artist({ index: 269, artist: 'TWICE (????)', country: 'kr', genre: 'Pop', gender: 'f', group_size: 9, debut_album_year: 2016 });
		const clean = artist({ index: 269, artist: 'TWICE (트와이스)', country: 'kr', genre: 'Pop', gender: 'f', group_size: 9, debut_album_year: 2015, uri: 'spotify:artist:x' });
		const deduped = dedupeSpotleArtists([mangled, clean]);
		expect(deduped).toHaveLength(1);
		expect(deduped[0].debut_album_year).toBe(2015);
	});

	it('dedupes mangled duplicate rows, preferring the complete copy', () => {
		const mangled = artist({ index: 145, artist: 'BLACKPINK (????)', country: 'kr', genre: 'Pop', gender: 'f' });
		const complete = artist({
			index: 145, artist: 'BLACKPINK (블랙핑크)', country: 'kr', genre: 'Pop', gender: 'f',
			uri: 'spotify:artist:41MozSoPIsD1dJM0CLPjZF'
		});
		const deduped = dedupeSpotleArtists([mangled, complete]);
		expect(deduped).toHaveLength(1);
		expect(deduped[0].uri).toBeTruthy();
	});
});

describe('soundmap direction labels describe the guess', () => {
	it('Beatles (1963) vs ABBA (1973): debut earlier, and filtering keeps ABBA only', () => {
		const beatles: Artist = {
			name: 'The Beatles', debut: 1963, popularity: 10, members: 'Group',
			genre: 'Rock', country: 'GB', gender: 'Male'
		};
		const abba: Artist = {
			name: 'ABBA', debut: 1973, popularity: 90, members: 'Group',
			genre: 'Pop', country: 'SE', gender: 'Mixed'
		};
		const feedback = calculateFeedback(beatles, abba);
		expect(feedback.debut).toBe('earlier'); // guess debuted earlier than answer
		expect(filterCandidates([beatles, abba], [{ artist: beatles, feedback }]).map((a) => a.name))
			.toEqual(['ABBA']);
	});
});

describe('loop-3 attribute replay fixes', () => {
	it('narutodle Kekkei Genkai taxonomy: Haku partial keeps Orochimaru', () => {
		// Jan 2 #975: Haku tile yellow (partial). Original compares types
		// (Haku Nature Transformation vs Orochimaru Body Enhancement +
		// Nature Transformation); solver compared specific names (Ice
		// Release) and eliminated the answer, 0 exact candidates.
		const attrs = GAME_SOLVER_CONFIGS.narutodle.attributes;
		const kekkei = attrs.find((a) => a.label === 'Kekkei Genkai')!;
		expect(kekkei.key).toBe('kekkeiGenkaiTypes');
		const haku: CharacterRecord = {
			championName: 'Haku', gender: 'Male', affiliations: ['Kiri'],
			jutsusTypes: ['Ninjutsu', 'Taijutsu'],
			kekkeiGenkais: [{ name: 'Ice Release', type: 'Nature Transformation' }],
			kekkeiGenkaiTypes: ['Nature Transformation'],
			natureTypes: ['Wind', 'Water'], classifications: ['Mercenary Ninja'], debut: 15
		};
		const orochimaru: CharacterRecord = {
			championName: 'Orochimaru', gender: 'Male', affiliations: ['Konoha', 'Akatsuki', 'Oto'],
			jutsusTypes: ['Ninjutsu', 'Taijutsu'],
			kekkeiGenkais: [
				{ name: "Jūgo's Clan's Kekkei Genkai", type: 'Body Enhancement' },
				{ name: 'Wood Release', type: 'Nature Transformation' }
			],
			kekkeiGenkaiTypes: ['Body Enhancement', 'Nature Transformation'],
			natureTypes: ['Wind', 'Lightning', 'Earth', 'Water', 'Fire'],
			classifications: ['Missing-nin'], debut: 45
		};
		// Partial semantics hold whichever field carries the values.
		expect(matchesGameDleFeedback(kekkei, haku[kekkei.key], orochimaru[kekkei.key], 'yellow_up')).toBe(true);
		expect(matchesGameDleFeedback({ ...kekkei, key: 'kekkeiGenkais' }, haku.kekkeiGenkais, orochimaru.kekkeiGenkais, 'yellow_up')).toBe(true);
		expect(matchesGameDleFeedback(kekkei, ['Ice Release'], ['Wood Release', 'Shikotsumyaku'], 'yellow_up')).toBe(true);
		const feedback: Record<string, FeedbackState> = {
			gender: 'green', affiliations: 'red', jutsusTypes: 'green',
			kekkeiGenkaiTypes: 'yellow_up', natureTypes: 'yellow_up',
			classifications: 'red', debut: 'yellow_up'
		};
		const kept = filterGameDleCandidates([haku, orochimaru], attrs, [{ character: haku, feedback }]);
		expect(kept.map((c) => c.championName)).toContain('Orochimaru');
	});

	it('narutodle display name matches the original: A, not A (Fourth Raikage)', () => {
		expect(displayGameDleName('A (Fourth Raikage)')).toBe('A');
		expect(displayGameDleName('Orochimaru')).toBe('Orochimaru');
		expect(matchesSearchText(displayGameDleName('A (Fourth Raikage)'), 'A')).toBe(true);
	});

	it('spotle Beyoncé accent in display data, search still matches unaccented', () => {
		const beyonce: SpotleArtist = {
			index: 42, artist: 'Beyonce', country: 'us', genre: 'Pop', gender: 'f',
			group_size: 1, debut_album_year: 2003, uri: 'spotify:artist:x'
		};
		const [deduped] = dedupeSpotleArtists([beyonce]);
		expect(deduped.artist).toBe('Beyoncé');
		expect(matchesSearchText(deduped.artist, 'Beyonce')).toBe(true);
	});
});
