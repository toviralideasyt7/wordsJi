/**
 * Shared profanity list (hangman H-PROFANITY, word-ladder WL-PROFANITY).
 * Kept out of displayed top answers and ladder intermediates: the
 * word-ladder daily rejected SHIT ("Not in our word list") while the
 * solver's top QUIT->REAL ladder routed through it. A word the user
 * typed themselves as start/end/pattern is never filtered by callers.
 */
const PROFANITY = new Set([
	'fuck', 'fucks', 'fucked', 'fucker', 'fucking', 'shit', 'shits', 'shitty',
	'bitch', 'bitches', 'cunt', 'cunts', 'nigger', 'niggers', 'nigga', 'niggas',
	'faggot', 'faggots', 'whore', 'whores', 'slut', 'sluts', 'bastard', 'bastards',
	'dick', 'dicks', 'pussy', 'cock', 'cocks', 'asshole', 'assholes', 'motherfucker',
	'motherfuckers', 'wanker', 'wankers', 'bollocks', 'prick', 'pricks', 'twat', 'twats'
]);

export function isProfaneWord(word: string): boolean {
	return PROFANITY.has(word.toLowerCase());
}
