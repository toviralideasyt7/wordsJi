export const SUPERSCRIPT_2 = '\u00B2';
export const SUPERSCRIPT_3 = '\u00B3';

export interface NormalizedEquation {
	text: string;
	/** Visible explanation when characters were converted or rejected. */
	notice: string | null;
}

/**
 * Normalize typed/pasted Nerdle input instead of silently dropping
 * characters: x / X / × become *, ÷ becomes /, and ^2 / ^3 become the
 * Maxi superscripts ² / ³. A trailing ^ is kept while typing so the
 * next keystroke can complete it. Anything else unusable is reported
 * in `notice` rather than vanishing.
 */
export function normalizeEquationInput(
	value: string,
	options: { maxi: boolean; targetLength: number }
): NormalizedEquation {
	const { maxi, targetLength } = options;
	let text = '';
	let notice: string | null = null;
	const chars = Array.from(value);

	for (let i = 0; i < chars.length; i += 1) {
		const char = chars[i];
		if (/[0-9+\-/=]/.test(char) || char === '*') {
			text += char;
		} else if (char === 'x' || char === 'X' || char === '\u00D7') {
			text += '*';
			notice = `Converted "${char}" to * (multiply).`;
		} else if (char === '\u00F7') {
			text += '/';
			notice = 'Converted "÷" to / (divide).';
		} else if (char === '^') {
			const next = chars[i + 1];
			if (!maxi) {
				notice = 'Powers (^2, ^3) are only used in Maxi mode.';
			} else if (next === '2' || next === '3') {
				text += next === '2' ? SUPERSCRIPT_2 : SUPERSCRIPT_3;
				notice = `Converted ^${next} to ${next === '2' ? SUPERSCRIPT_2 : SUPERSCRIPT_3}.`;
				i += 1;
			} else if (i === chars.length - 1) {
				text += '^'; // pending: waiting for 2 or 3
				notice = 'Type 2 or 3 to finish the power (² or ³).';
			} else {
				notice = 'Only ^2 and ^3 are supported in Maxi.';
			}
		} else if (char === SUPERSCRIPT_2 || char === SUPERSCRIPT_3) {
			if (maxi) {
				text += char;
			} else {
				notice = 'Powers (², ³) are only used in Maxi mode.';
			}
		} else if (char === '(' || char === ')') {
			if (maxi) {
				text += char;
			} else {
				notice = 'Brackets are only used in Maxi mode.';
			}
		} else if (char.trim() !== '') {
			notice = `"${char}" is not part of a Nerdle equation and was removed.`;
		}
	}

	// A pending trailing ^ does not count toward the equation length yet.
	const pending = text.endsWith('^') ? 1 : 0;
	if (text.length - pending > targetLength) {
		text = text.slice(0, targetLength + pending);
		notice = `Equations in this mode are ${targetLength} characters; extra characters were removed.`;
	}

	return { text, notice };
}

/** True when the normalized input is a complete equation ready to add. */
export function isCompleteEquation(text: string, targetLength: number): boolean {
	return text.length === targetLength && !text.includes('^');
}
