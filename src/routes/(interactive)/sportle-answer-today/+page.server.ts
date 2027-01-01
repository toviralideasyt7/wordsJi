// Sportle (sports) has no solver or data in this repo. Send its old URLs
// to the solver hub, never to Spotle (Spotify artists), a different game.
import { redirect } from '@sveltejs/kit';

export function load() {
	throw redirect(301, '/solver');
}
