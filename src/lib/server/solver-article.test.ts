import { describe, expect, it } from 'vitest';
import { ARTICLE_CONTENT } from '$lib/content/registry';
import { getSolverArticle } from './solver-article';

// Key selection must match what WordlebotPage did before the registry moved
// server-side, or solver pages would render the wrong (or no) article.
describe('getSolverArticle', () => {
	it('returns the wordle article for the 5-letter solver', () => {
		const article = getSolverArticle({
			appConfig: { pageType: 'solver', game: 'wordle', wordLength: 5 }
		} as never);
		expect(article).toBe(ARTICLE_CONTENT['wordle-solver']);
	});

	it('returns the all-wordle article for non-5 lengths', () => {
		for (const wordLength of [3, 4, 6, 11]) {
			const article = getSolverArticle({
				appConfig: { pageType: 'solver', game: 'wordle', wordLength }
			} as never);
			expect(article).toBe(ARTICLE_CONTENT['all-wordle-solver']);
		}
	});

	it('maps variant games to their own articles', () => {
		const cases: Record<string, string> = {
			canuckle: 'canuckle-solver',
			hardle: 'hardle-solver',
			spotle: 'spotle-wordle-solver',
			octordle: 'octordle-solver'
		};
		for (const [game, key] of Object.entries(cases)) {
			const article = getSolverArticle({
				appConfig: { pageType: 'solver', game }
			} as never);
			expect(article).toBe(ARTICLE_CONTENT[key]);
		}
	});

	it('returns undefined for non-solver pages (canuckle archive/today)', () => {
		expect(
			getSolverArticle({ appConfig: { pageType: 'canuckle-archive' } } as never)
		).toBeUndefined();
	});
});
