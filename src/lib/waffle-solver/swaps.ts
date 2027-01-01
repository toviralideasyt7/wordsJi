export interface WaffleSwap {
	/** Index into the 21-cell board (0-20). */
	from: number;
	to: number;
	fromLetter: string;
	toLetter: string;
}

/**
 * Minimum swap chain that turns `board` into `solution` (both 21 letters,
 * same letter multiset). Direct swaps (two cells holding each other's
 * letter) are taken first; what remains forms 3-cycles that cost two
 * swaps each. That greedy order is optimal for duplicate letters: every
 * swap fixes at least one cell, direct swaps fix two, and no swap can
 * fix more than two.
 */
export function computeSwapChain(board: string, solution: string): WaffleSwap[] {
	const current = board.toUpperCase().split('');
	const target = solution.toUpperCase().split('');
	const swaps: WaffleSwap[] = [];

	const applySwap = (from: number, to: number) => {
		swaps.push({ from, to, fromLetter: current[from], toLetter: current[to] });
		[current[from], current[to]] = [current[to], current[from]];
	};

	for (let i = 0; i < current.length; i += 1) {
		if (current[i] === target[i]) continue;
		// Prefer a partner that fixes both cells in one swap.
		let partner = -1;
		for (let j = i + 1; j < current.length; j += 1) {
			if (current[j] === target[i] && current[i] === target[j]) {
				partner = j;
				break;
			}
		}
		if (partner === -1) {
			for (let j = i + 1; j < current.length; j += 1) {
				if (current[j] === target[i] && current[j] !== target[j]) {
					partner = j;
					break;
				}
			}
		}
		if (partner === -1) break; // letter multisets differ; cannot finish
		applySwap(i, partner);
		if (current[i] !== target[i]) i -= 1; // 3-cycle: revisit this cell
	}

	return swaps;
}
