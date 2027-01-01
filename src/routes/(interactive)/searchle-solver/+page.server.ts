import { getSearchlePuzzleForDate } from '$lib/searchle/daily';
import { getPuzzleDateForGame } from '$lib/puzzle-window';
import { ARTICLE_CONTENT } from '$lib/content/registry';
import type { PageServerLoad } from './$types';

// Article loaded server-side on purpose — see colordle-solver/+page.server.ts.
// Importing ARTICLE_CONTENT in the component shipped the whole content
// registry (~672 KB built) in this route's client bundle for one article.
export const load: PageServerLoad = () => ({
	dailyPuzzle: getSearchlePuzzleForDate(getPuzzleDateForGame('searchle')),
	article: ARTICLE_CONTENT['searchle-solver']
});
