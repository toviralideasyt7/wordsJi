import { describe, expect, it } from 'vitest';
import { mixColors, refineColorfleSuggestions, rgbToHex, solveFromHexTopN } from './colorfle';

describe('colorfle solver', () => {
	it('normal mode: top mix for #c09b86 is Brown/Lavender/Light Yellow', () => {
		const [top] = solveFromHexTopN('#c09b86', 5, 0);
		expect(top.colorNames).toEqual(['Brown', 'Lavender', 'Light Yellow']);
		expect(top.targetHex).toBe('#c09b86');
		expect(top.similarity).toBe(100);
	});

	it('hard mode: 4-colour mix Green/White/Olive/Light Yellow reaches #91c77f', () => {
		// Green 40 / White 30 / Olive 20 / Light Yellow (#FFFAC8) 10
		expect(rgbToHex(mixColors([9, 0, 11, 1], 1))).toBe('#91c77f');
		const [top] = solveFromHexTopN('#91c77f', 5, 1);
		expect(top.colors).toHaveLength(4);
		expect(top.colorNames).toEqual(['Green', 'White', 'Olive', 'Light Yellow']);
		expect(top.targetHex).toBe('#91c77f');
		expect(top.similarity).toBe(100);
	});

	it('refine ranks feedback-consistent hard combinations by target similarity', () => {
		const refined = refineColorfleSuggestions(
			[{ colors: [1, 0, 11, 9], feedback: ['yellow', 'green', 'green', 'yellow'] }],
			1,
			'#91c77f',
			5
		);
		expect(refined.length).toBeGreaterThan(0);
		expect(refined[0].colors).toEqual([9, 0, 11, 1]);
		for (let i = 1; i < refined.length; i += 1) {
			expect(refined[i - 1].similarity).toBeGreaterThanOrEqual(refined[i].similarity);
		}
	});
});
