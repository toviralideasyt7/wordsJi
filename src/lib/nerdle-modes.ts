/**
 * Nerdle solver modes. The solver worker only knows the five
 * single-board modes (minibi/quad/speed/instant all return
 * "Invalid mode"), so multi-board and clue modes are solved per board
 * with their base mode.
 *
 * Instant (ND-INSTANT-UI): the game shows a clue row up front (e.g.
 * `-3164=/8` with feedback 11111112) and allows one guess. The clue is
 * not a valid equation, so /validate rejects it — clue rows must skip
 * validation and go straight to /solve as a classic guess, which
 * returns the unique completion (36/4-1=8, remaining 1).
 */
export type NerdleBaseMode = 'micro' | 'mini' | 'midi' | 'classic' | 'maxi';
export type NerdleGameMode = NerdleBaseMode | 'minibi' | 'quad' | 'speed' | 'instant';
export type NerdleFeedback = 0 | 1 | 2;

export interface NerdleModeConfig {
	length: number;
	name: string;
	example: string;
	guesses: number;
	boards: number;
	baseMode: NerdleBaseMode;
	/** First row is the game's clue, not a player guess. */
	clue?: boolean;
}

export const NERDLE_MODE_CONFIG: Record<NerdleGameMode, NerdleModeConfig> = {
	micro: { length: 5, name: 'Micro', example: '2+1=3', guesses: 6, boards: 1, baseMode: 'micro' },
	mini: { length: 6, name: 'Mini', example: '4*7=28', guesses: 6, boards: 1, baseMode: 'mini' },
	midi: { length: 7, name: 'Midi', example: '6-1*4=2', guesses: 6, boards: 1, baseMode: 'midi' },
	classic: { length: 8, name: 'Classic', example: '43-28=15', guesses: 6, boards: 1, baseMode: 'classic' },
	maxi: { length: 10, name: 'Maxi', example: '239-171=68', guesses: 6, boards: 1, baseMode: 'maxi' },
	minibi: { length: 6, name: 'Mini Bi', example: '10/5=2', guesses: 7, boards: 2, baseMode: 'mini' },
	quad: { length: 8, name: 'Quad', example: '43-28=15', guesses: 10, boards: 4, baseMode: 'classic' },
	speed: { length: 8, name: 'Speed', example: '43-28=15', guesses: 6, boards: 2, baseMode: 'classic' },
	instant: { length: 8, name: 'Instant', example: '-3164=/8', guesses: 1, boards: 1, baseMode: 'classic', clue: true }
};

export const NERDLE_MODE_ENTRIES = Object.entries(NERDLE_MODE_CONFIG) as Array<
	[NerdleGameMode, NerdleModeConfig]
>;

/**
 * Whether adding this row must skip the worker /validate call: clue
 * rows (Instant's first row) are not valid equations by design, and
 * solver-suggested equations are already known-valid.
 */
export function nerdleShouldSkipValidation(
	mode: NerdleGameMode,
	guessCount: number,
	options: { skipValidation?: boolean } = {}
): boolean {
	if (options.skipValidation) return true;
	return Boolean(NERDLE_MODE_CONFIG[mode].clue) && guessCount === 0;
}

/**
 * Default tile feedback for a newly added row. Instant clue tiles are
 * given as present/correct, never absent, so the clue row starts all
 * purple (1) and the player taps the green tiles; normal guesses
 * start all gray (0).
 */
export function nerdleDefaultFeedback(
	mode: NerdleGameMode,
	guessCount: number
): NerdleFeedback[] {
	const config = NERDLE_MODE_CONFIG[mode];
	const value: NerdleFeedback = config.clue && guessCount === 0 ? 1 : 0;
	return new Array(config.length).fill(value) as NerdleFeedback[];
}
