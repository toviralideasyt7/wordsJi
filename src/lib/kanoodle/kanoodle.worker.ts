/**
 * Kanoodle Find-All Web Worker (K-FREEZE).
 *
 * Counting up to 10,000 solutions on an empty board took ~1.2s of
 * main-thread time and froze the page. It now runs here, posting
 * progress every 100 solutions; the page can cancel by terminating
 * the worker. Quick Solve stays on the main thread (fast, unchanged).
 *
 * Protocol:
 *   main -> worker: { board, maxSolutions }
 *   worker -> main: { type: 'progress', found }
 *                   { type: 'done', result }
 */
/// <reference lib="webworker" />

import { kanoodleSolve } from './solver';

export interface KanoodleWorkerRequest {
	board: (string | null)[][];
	maxSolutions: number;
}

export type KanoodleWorkerResponse =
	| { type: 'progress'; found: number }
	| { type: 'done'; result: ReturnType<typeof kanoodleSolve> };

self.onmessage = (event: MessageEvent<KanoodleWorkerRequest>) => {
	const { board, maxSolutions } = event.data;
	const result = kanoodleSolve(board, {
		findAll: true,
		maxSolutions,
		onProgress: (found) => {
			const response: KanoodleWorkerResponse = { type: 'progress', found };
			self.postMessage(response);
		}
	});
	const response: KanoodleWorkerResponse = { type: 'done', result };
	self.postMessage(response);
};
