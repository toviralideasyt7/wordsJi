import countriesPayload from '$lib/data/countryle/countries.json';

export interface CountryData {
  id: number;
  country: string;
  continent: string;
  hemisphere: string;
  population: number;
  surface: number;
  avgTemperature: number;
  coordinates: string;
  percentOfRenewableE?: number;
  co2Total?: number;
  coastlineLength?: number;
  maxAltitude?: number;
  PIB?: number;
  rankingFifa?: number;
  footballMatches?: number;
  mapsUrl?: string;
  density?: number;
}

export type DiffType = 'LESS' | 'LITTLE_LESS' | 'EQUAL' | 'LITTLE_MORE' | 'MORE' | 'DIFFERENT';
export type DirectionType = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'EQUAL';

export interface CountryHint {
  id: string;
  country: CountryData;
  hemisphereDiff: DiffType;
  continentHit: boolean;
  avgTemperatureDiff: DiffType;
  populationDiff: DiffType;
  coordinatesDiff: DirectionType;
}

interface CountriesPayload {
  updatedDate?: string;
  countries: CountryData[];
}

const countriesData = countriesPayload as CountriesPayload;

export const directionLabels: Record<DirectionType, string> = {
  N: 'N',
  NE: 'NE',
  E: 'E',
  SE: 'SE',
  S: 'S',
  SW: 'SW',
  W: 'W',
  NW: 'NW',
  EQUAL: 'Exact'
};

export const directionOptions: DirectionType[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'EQUAL'];

export function getAllCountries(): CountryData[] {
  return [...(countriesData.countries ?? [])].sort((left, right) =>
    left.country.localeCompare(right.country)
  );
}

export function getCountryById(id: number): CountryData | null {
  return countriesData.countries.find((country) => country.id === id) ?? null;
}


export function getTemperatureDiff(guessedTemp: number, targetTemp: number): DiffType {
  const diff = guessedTemp - targetTemp;
  if (diff > 3) return 'LESS';
  if (diff > 1) return 'LITTLE_LESS';
  if (-diff > 3) return 'MORE';
  if (-diff > 1) return 'LITTLE_MORE';
  return 'EQUAL';
}

export function getPopulationDiff(guessedPop: number, targetPop: number): DiffType {
  const closeThreshold = 5;
  const farThreshold = 15;
  const lowerClose = targetPop * (1 - closeThreshold / 100);
  const upperClose = targetPop * (1 + closeThreshold / 100);
  const lowerFar = targetPop * (1 - farThreshold / 100);
  const upperFar = targetPop * (1 + farThreshold / 100);

  if (guessedPop > upperFar) return 'LESS';
  if (guessedPop > upperClose) return 'LITTLE_LESS';
  if (guessedPop < lowerFar) return 'MORE';
  if (guessedPop < lowerClose) return 'LITTLE_MORE';
  return 'EQUAL';
}

export function getHemisphereDiff(guessed: string, target: string): DiffType {
  return guessed === target ? 'EQUAL' : 'DIFFERENT';
}

export function getContinentHit(guessed: string, target: string): boolean {
  return guessed === target;
}

export function getRhumbLineBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;
  const dPhi = Math.log(Math.tan(Math.PI / 4 + lat2Rad / 2) / Math.tan(Math.PI / 4 + lat1Rad / 2));
  let bearing = (Math.atan2(dLon, dPhi) * 180) / Math.PI;
  bearing = (bearing + 360) % 360;
  return bearing;
}

export function getDirectionFromBearing(bearing: number, sameCoords = false): DirectionType {
  if (sameCoords) return 'EQUAL';
  if (bearing >= 337.5 || bearing < 22.5) return 'N';
  if (bearing >= 22.5 && bearing < 67.5) return 'NE';
  if (bearing >= 67.5 && bearing < 112.5) return 'E';
  if (bearing >= 112.5 && bearing < 157.5) return 'SE';
  if (bearing >= 157.5 && bearing < 202.5) return 'S';
  if (bearing >= 202.5 && bearing < 247.5) return 'SW';
  if (bearing >= 247.5 && bearing < 292.5) return 'W';
  if (bearing >= 292.5 && bearing < 337.5) return 'NW';
  return 'EQUAL';
}

export function calculateDirection(coord1: string, coord2: string): DirectionType {
  const [lat1, lon1] = coord1.split(',').map(Number);
  const [lat2, lon2] = coord2.split(',').map(Number);

  if (lat1 === lat2 && lon1 === lon2) return 'EQUAL';

  return getDirectionFromBearing(getRhumbLineBearing(lat1, lon1, lat2, lon2));
}

export function filterCountriesByHints(
  allCountries: CountryData[],
  hints: CountryHint[]
): { country: CountryData; score: number }[] {
  if (hints.length === 0) {
    return allCountries.map((country) => ({ country, score: 0 }));
  }

  const results: { country: CountryData; score: number }[] = [];

  for (const candidate of allCountries) {
    let matchesAll = true;

    for (const hint of hints) {
      // A guessed country cannot be the answer unless the game reported the
      // exact-match (EQUAL) direction for it.
      if (candidate.id === hint.country.id && hint.coordinatesDiff !== 'EQUAL') {
        matchesAll = false;
        break;
      }
      if (getHemisphereDiff(hint.country.hemisphere, candidate.hemisphere) !== hint.hemisphereDiff) {
        matchesAll = false;
        break;
      }
      if (getContinentHit(hint.country.continent, candidate.continent) !== hint.continentHit) {
        matchesAll = false;
        break;
      }
      if (
        getTemperatureDiff(hint.country.avgTemperature, candidate.avgTemperature) !==
        hint.avgTemperatureDiff
      ) {
        matchesAll = false;
        break;
      }
      if (getPopulationDiff(hint.country.population, candidate.population) !== hint.populationDiff) {
        matchesAll = false;
        break;
      }
      // Exact direction sector only: adjacent sectors (the old +/-1 / Score
      // 90 behaviour) contradict the entered clue and must not survive.
      if (calculateDirection(hint.country.coordinates, candidate.coordinates) !== hint.coordinatesDiff) {
        matchesAll = false;
        break;
      }
    }

    if (matchesAll) {
      results.push({ country: candidate, score: 100 });
    }
  }

  return rankCountryleCandidates(results.map((result) => result.country));
}

/**
 * Rank candidates as next guesses by feedback entropy (how evenly the
 * clue feedback would split the remaining pool), not alphabetically —
 * win-loop round 1 listed Bahrain first purely by name. Score is the
 * entropy in bits x100. Pools are <= ~200, pairwise is trivial.
 */
export function rankCountryleCandidates(
  candidates: CountryData[]
): { country: CountryData; score: number }[] {
  if (candidates.length <= 1) {
    return candidates.map((country) => ({ country, score: 100 }));
  }
  const signature = (guess: CountryData, answer: CountryData) =>
    [
      getHemisphereDiff(guess.hemisphere, answer.hemisphere),
      getContinentHit(guess.continent, answer.continent),
      getTemperatureDiff(guess.avgTemperature, answer.avgTemperature),
      getPopulationDiff(guess.population, answer.population),
      calculateDirection(guess.coordinates, answer.coordinates)
    ].join('|');

  return candidates
    .map((country) => {
      const buckets = new Map<string, number>();
      for (const answer of candidates) {
        const key = signature(country, answer);
        buckets.set(key, (buckets.get(key) ?? 0) + 1);
      }
      let entropy = 0;
      for (const size of buckets.values()) {
        const p = size / candidates.length;
        entropy -= p * Math.log2(p);
      }
      return { country, score: Math.round(entropy * 100), entropy };
    })
    .sort(
      (left, right) =>
        right.entropy - left.entropy ||
        left.country.country.localeCompare(right.country.country)
    )
    .map(({ country, score }) => ({ country, score }));
}

export function formatPopulation(value: number): string {
  if (value >= 1000000000) return `${(value / 1000000000).toFixed(1)}B`;
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(value);
}

export function formatTemperature(value: number): string {
  return `${value.toFixed(1)}°C`;
}
