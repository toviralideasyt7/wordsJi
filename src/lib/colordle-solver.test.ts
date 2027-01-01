import { describe, expect, it } from 'vitest';
import {
	findBestCandidates,
	findNearMissCandidates,
	rankColorSuggestions,
	resolveTargetColors,
	type ColorData
} from './colordle';

const pool: ColorData[] = [
	{ name: '1975 Earth Red', hex: '#7b463b' },
	{ name: 'Ahmar Red', hex: '#c22147' },
	{ name: 'Red', hex: '#ff0000' },
	{ name: 'Redwood', hex: '#a45a52' },
	{ name: 'Coral', hex: '#ff7f50' },
	{ name: 'Oxford Blue', hex: '#002147' }
];

describe('colordle suggestions (CD-02)', () => {
	it('typing "red" surfaces exact "Red" first', () => {
		const ranked = rankColorSuggestions(pool, 'red', 20);
		expect(ranked[0].name).toBe('Red');
		expect(ranked.map((c) => c.name)).toContain('1975 Earth Red');
	});

	it('missing targets are excluded, not added as black', () => {
		const resolved = resolveTargetColors(['Definitely Not A Colour Zzzqqq']);
		expect(resolved).toEqual([]);
	});
});

describe('colordle near-misses (CD-01)', () => {
	it('wrong % gives zero exact candidates but ranked near-misses', () => {
		const guesses = [{ guess: { name: 'Coral', hex: '#ff7f50' }, percent: 0.01 }];
		expect(findBestCandidates(pool, guesses)).toEqual([]);
		const near = findNearMissCandidates(pool, guesses, 3);
		expect(near.length).toBe(3);
		expect(near[0].totalError).toBeLessThanOrEqual(near[1].totalError);
		expect(near[0].calculatedPercents).toHaveLength(1);
	});

	it('true feedback still finds Oxford Blue exactly', () => {
		// Coral vs Oxford Blue #002147 = 37.96% (live QA probe).
		const guesses = [{ guess: { name: 'Coral', hex: '#ff7f50' }, percent: 37.96 }];
		const exact = findBestCandidates(pool, guesses);
		expect(exact.map((c) => c.name)).toContain('Oxford Blue');
	});
});
