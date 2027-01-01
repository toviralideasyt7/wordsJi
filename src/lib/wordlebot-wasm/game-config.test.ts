import { describe, expect, it } from 'vitest';
import { getWordlebotGame, resolveMaxGuesses } from './game-config';

describe('max-guesses defaults match the original games (win-loop minor 7)', () => {
	it('uses each game allowance as the default', () => {
		expect(getWordlebotGame('fibble').defaultMax).toBe(8);
		expect(getWordlebotGame('warmle').defaultMax).toBe(5);
		expect(getWordlebotGame('hardle').defaultMax).toBe(10);
		expect(getWordlebotGame('thirdle').defaultMax).toBe(6);
		expect(getWordlebotGame('dordle').defaultMax).toBe(7);
		expect(getWordlebotGame('quordle').defaultMax).toBe(9);
		expect(getWordlebotGame('octordle').defaultMax).toBe(13);
	});

	it('migrates a saved legacy default to the corrected default', () => {
		expect(resolveMaxGuesses('fibble', 9)).toBe(8);
		expect(resolveMaxGuesses('warmle', 6)).toBe(5);
		expect(resolveMaxGuesses('hardle', 8)).toBe(10);
		expect(resolveMaxGuesses('thirdle', 3)).toBe(6);
	});

	it('keeps a deliberately chosen saved value', () => {
		expect(resolveMaxGuesses('fibble', 12)).toBe(12);
		expect(resolveMaxGuesses('thirdle', 9)).toBe(9);
		expect(resolveMaxGuesses('wordle', undefined)).toBe(6);
	});
});

describe('hardle feedback mode', () => {
	it('is count-based, not tile colours', () => {
		expect(getWordlebotGame('hardle').feedback).toBe('hardle');
		expect(getWordlebotGame('hardle').description).toContain('two counts');
	});
});
