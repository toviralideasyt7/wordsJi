import { ARTICLE_CONTENT } from '$lib/content/registry';
import type { PageServerLoad } from './$types';

/**
 * Server-only load, on purpose — see colordle-solver/+page.server.ts.
 * Importing ARTICLE_CONTENT in the component pulled the whole content
 * registry (~672 KB built, ~199 KB wire) into this route's client bundle
 * just to render one article. Loading it here keeps the registry in the
 * server graph; the prerendered document carries only this article's data.
 */
export const load: PageServerLoad = () => ({
	article: ARTICLE_CONTENT['word-ladder-solver']
});
