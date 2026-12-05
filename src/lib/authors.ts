import { generatePersonAuthorSchema } from '$lib/seo';

// All pages use Satwik Samanta as the credited editor for consistency.
export const SATWIK_SAMANTA_AUTHOR_NAME = 'Satwik Samanta';
export const SATWIK_SAMANTA_AUTHOR_URL = 'https://wordauditor.com/about#satwik-samanta';
export const SATWIK_SAMANTA_AUTHOR_IMAGE = '/satwik-samanta.webp';
export const SATWIK_SAMANTA_AUTHOR_IMAGE_URL = 'https://wordauditor.com/satwik-samanta.webp';
export const SATWIK_SAMANTA_AUTHOR_DESCRIPTION =
	'Satwik Samanta is the founder, builder, and editor of WordAuditor. He maintains the answer pipelines and solver tools, and edits the answer pages and puzzle strategy content the site publishes. His work focuses on clear answer presentation, source verification, solver guidance, and fast corrections when a game changes.';
export const SATWIK_SAMANTA_AUTHOR_JOB_TITLE = 'Founder, Builder and Editor';
export const SATWIK_SAMANTA_AUTHOR_KNOWS_ABOUT = [
	'Wordle',
	'Word Puzzles',
	'Daily Puzzle Answers',
	'Puzzle Solver Tools',
	'Information Theory'
];

export const SATWIK_SAMANTA_AUTHOR_SAME_AS = [
	'https://www.pinterest.com/wordsolverx/',
	'https://www.facebook.com/wordsolverx/',
	'https://t.me/wordsolverx'
];

export function getAuthorForGame(_gameName: string): string {
	return SATWIK_SAMANTA_AUTHOR_NAME;
}

export function getAuthorProfileUrl(_authorName?: string): string {
	return SATWIK_SAMANTA_AUTHOR_URL;
}

export function getSatwikSamantaAuthorSchema() {
	return generatePersonAuthorSchema(
		SATWIK_SAMANTA_AUTHOR_NAME,
		SATWIK_SAMANTA_AUTHOR_URL,
		SATWIK_SAMANTA_AUTHOR_IMAGE_URL,
		SATWIK_SAMANTA_AUTHOR_JOB_TITLE,
		SATWIK_SAMANTA_AUTHOR_KNOWS_ABOUT,
		SATWIK_SAMANTA_AUTHOR_SAME_AS
	);
}
