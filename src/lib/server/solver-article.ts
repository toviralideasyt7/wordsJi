import { ARTICLE_CONTENT, type StaticArticleContent } from '$lib/content/registry';
import type { WordlebotPageConfig } from '$lib/wordlebot-wasm/types';

/**
 * Server-only article lookup for the Wordlebot solver shell.
 *
 * WordlebotPage used to import ARTICLE_CONTENT itself, which pulled the whole
 * content registry (~672 KB built, ~199 KB wire) into the client bundle of
 * every Wordle-family solver page (wordle, lengths, variants — 20 pages) just
 * to render one article that is already SSR'd in the HTML. The route loads
 * call this instead and pass the single article down as a prop; the registry
 * stays in the server graph and the prerendered document carries only this
 * article's data. Same pattern as colordle-solver/+page.server.ts.
 *
 * Key selection is byte-for-byte the logic that lived in WordlebotPage.
 */
const SOLVER_ARTICLE_KEYS: Record<string, string> = {
	canuckle: 'canuckle-solver',
	hardle: 'hardle-solver',
	warmle: 'warmle-solver',
	woodle: 'woodle-solver',
	'w-peaks': 'w-peaks-solver',
	xordle: 'xordle-solver',
	fibble: 'fibble-solver',
	dordle: 'dordle-solver',
	quordle: 'quordle-solver',
	octordle: 'octordle-solver',
	spotle: 'spotle-wordle-solver'
};

export function getSolverArticle(
	config: Pick<WordlebotPageConfig, 'appConfig'>
): StaticArticleContent | undefined {
	const app = config.appConfig;
	if (app.pageType !== 'solver') return undefined;
	const key =
		app.game === 'wordle' && app.wordLength && app.wordLength !== 5
			? 'all-wordle-solver'
			: (SOLVER_ARTICLE_KEYS[app.game] ?? 'wordle-solver');
	return ARTICLE_CONTENT[key];
}
