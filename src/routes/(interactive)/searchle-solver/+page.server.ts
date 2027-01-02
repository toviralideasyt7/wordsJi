import { getSearchlePuzzleForDate, formatSearchleDate } from '$lib/searchle/daily';
import { getPuzzleDateForGame } from '$lib/puzzle-window';
import { getSearchleDbAnswer } from '$lib/server/daily-games-answers';
import { ARTICLE_CONTENT } from '$lib/content/registry';
import type { PageServerLoad } from './$types';

// Article loaded server-side on purpose — see colordle-solver/+page.server.ts.
// Importing ARTICLE_CONTENT in the component shipped the whole content
// registry (~672 KB built) in this route's client bundle for one article.
export const load: PageServerLoad = async () => {
	const today = getPuzzleDateForGame('searchle');
	// Loop-3: the solver page rotated the stale bundled pool while the
	// answer page used the verified daily-games record, so its "daily
	// prompt" lagged the real game by a day (Jan 2: solver said
	// "do cows have...", game served "can owls..."). Use the same
	// verified answer; when its prompt is not in the dataset yet the
	// page says so honestly instead of showing yesterday's prompt.
	const dbAnswer = await getSearchleDbAnswer(formatSearchleDate(today));
	return {
		dailyPuzzle: getSearchlePuzzleForDate(today, dbAnswer ?? undefined),
		article: ARTICLE_CONTENT['searchle-solver']
	};
};
