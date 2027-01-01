import { describe, expect, it } from 'vitest';
import {
	fallbackSuggestions,
	normalizeSuggestions,
	shouldUseWasmFallback,
	solveInTypeScript,
	standardFeedback,
	xordleCandidates,
	zeroCandidateMessage
} from './solver-fixes';
import type { SolverDataset, SolverState } from './types';

const dataset: SolverDataset = {
	length: 5,
	guesses: [
		'AUDIO',
		'CRANE',
		'SLATE',
		'HABIT',
		'HADST',
		'PLANT',
		'HAPPY',
		'BRAKE',
		'TRACE',
		'ROATE',
		'RAISE',
		'QZXQZ'
	],
	restrictedAnswers: ['CRANE', 'SLATE', 'HABIT', 'TRACE'],
	completeAnswers: ['CRANE', 'SLATE', 'HABIT', 'TRACE', 'PLANT'],
	easyRankings: {}
};

function state(partial: Partial<SolverState>): SolverState {
	return {
		game: 'wordle',
		gameName: 'Wordle',
		boards: 1,
		wordLength: 5,
		feedbackMode: 'standard',
		description: '',
		dataset,
		bank: 'restricted',
		hardMode: false,
		maxGuesses: 9,
		warmleDistance: 3,
		turns: [],
		...partial
	};
}

describe('standardFeedback', () => {
	it('is duplicate-aware', () => {
		expect(standardFeedback('LLAMA', 'LYRIC')).toBe('GBBBB');
		expect(standardFeedback('HAPPY', 'HABIT')).toBe('GGBBB');
		expect(standardFeedback('AUDIO', 'CRANE')).toBe('YBBBB');
	});
});

describe('xordle filtering (QA FAIL: AUDIO Y.... vs CRANE/SLATE gave 0)', () => {
	it('offers starting guesses and candidates on an empty board', () => {
		const response = solveInTypeScript(
			state({ game: 'xordle', feedbackMode: 'xordle' })
		);
		expect(response.totalLikely).toBeGreaterThan(0);
		expect(response.suggestions.length).toBeGreaterThan(0);
	});

	it('keeps both hidden words after merged feedback', () => {
		const { likely } = xordleCandidates(
			dataset,
			[{ guess: 'AUDIO', feedback: ['YBBBB'] }],
			'restricted'
		);
		expect(likely).toContain('CRANE');
		expect(likely).toContain('SLATE');
		expect(likely).not.toContain('AUDIO');
	});

	it('keeps both after a green row for one word', () => {
		const { likely } = xordleCandidates(
			dataset,
			[
				{ guess: 'AUDIO', feedback: ['YBBBB'] },
				{ guess: 'CRANE', feedback: ['GGGGG'] }
			],
			'restricted'
		);
		expect(likely).toContain('CRANE');
		expect(likely).toContain('SLATE');
	});
});

describe('canuckle unlikely-bank dead end (QA: HABIT, "No guesses available")', () => {
	it('suggests the remaining words', () => {
		const response = solveInTypeScript(
			state({
				game: 'canuckle',
				turns: [
					{ guess: 'PLANT', feedback: ['BBYBG'] },
					{ guess: 'HAPPY', feedback: ['GGBBB'] }
				]
			})
		);
		expect(response.likelyAnswers[0]).toContain('HABIT');
		expect(response.suggestions.map((suggestion) => suggestion.word)).toContain('HABIT');
		expect(response.suggestions[0].note).toBe('remaining possibility');
	});

	it('fallbackSuggestions uses unlikely answers when probable is empty', () => {
		const suggestions = fallbackSuggestions({
			totalLikely: 0,
			totalUnlikely: 2,
			suggestions: [],
			likelyAnswers: [[]],
			unlikelyAnswers: [['HABIT', 'HADST']],
			boardCount: 1
		});
		expect(suggestions.map((suggestion) => suggestion.word)).toEqual(['HABIT', 'HADST']);
	});
});

describe('normalizeSuggestions', () => {
	it('sorts by the displayed metric', () => {
		const { suggestions, unit } = normalizeSuggestions([
			{ word: 'TRACE', average: 4.597, wrong: 0 },
			{ word: 'SALET', average: 4.585, wrong: 0 },
			{ word: 'SLATE', average: 4.588, wrong: 0 }
		]);
		expect(unit).toBe('guesses');
		expect(suggestions.map((suggestion) => suggestion.word)).toEqual([
			'SALET',
			'SLATE',
			'TRACE'
		]);
	});

	it('drops the identical 0.10% placeholder solve rate', () => {
		const { unit } = normalizeSuggestions([
			{ word: 'ROATE', average: 3.1, wrong: 0.999 },
			{ word: 'RAISE', average: 3.2, wrong: 0.999 }
		]);
		expect(unit).toBe('guesses');
	});

	it('never mixes units in one list (Hardle)', () => {
		const { unit } = normalizeSuggestions([
			{ word: 'ROATE', average: 3.782, wrong: 0 },
			{ word: 'ARIEL', average: 3.9, wrong: 0.0004 }
		]);
		expect(unit).toBe('guesses');
	});
});

describe('zeroCandidateMessage', () => {
	it('explains impossible Woodle counts', () => {
		const message = zeroCandidateMessage(
			state({
				game: 'woodle',
				feedbackMode: 'woodle',
				turns: [{ guess: 'SLATE', feedback: ['GGGGG'] }]
			})
		);
		expect(message).toContain('No word matches');
		const impossible = zeroCandidateMessage(
			state({
				game: 'woodle',
				feedbackMode: 'woodle',
				wordLength: 5,
				turns: [{ guess: 'SLATE', feedback: ['GGGGGYYYYY'] }]
			})
		);
		expect(impossible).toContain('cannot exceed 5');
	});
});

describe('shouldUseWasmFallback', () => {
	it('refuses the empty board (unbounded 22-68s WASM simulation)', () => {
		expect(shouldUseWasmFallback({ turns: [] })).toBe(false);
	});

	it('allows fallback once a turn has collapsed the candidate pool', () => {
		expect(
			shouldUseWasmFallback({ turns: [{ guess: 'CRANE', feedback: ['BBBBB'] }] as never })
		).toBe(true);
	});
});
