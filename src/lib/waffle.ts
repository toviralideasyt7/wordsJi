import { format } from 'date-fns';
import { getPuzzleDateForGame } from '$lib/puzzle-window';

export interface WaffleDayData {
    date: Date;
    formattedDate: string;
    puzzle: string;
    solution: string;
    words: string[];
    definitions: {
        type: string;
        definition: string;
        example: string;
        phonetic: string;
        word: string;
    }[];
    number: number;
}

const WAFFLE_WORKER_URL = 'https://api.wafflegame.workers.dev';

export async function getWaffleDataForDate(date: Date): Promise<WaffleDayData | null> {
    const activePuzzleDate = getPuzzleDateForGame('waffle');
    const activePuzzleDateStr = format(activePuzzleDate, 'yyyy-MM-dd');
    const dateStr = format(date, 'yyyy-MM-dd');

    // Choose endpoint: Use /today for the dedicated route or if dates match
    const isToday = dateStr === activePuzzleDateStr;
    const endpoint = isToday ? '/today' : `/date/${dateStr}`;

    try {
        const url = `${WAFFLE_WORKER_URL}${endpoint}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            },
            // next: { revalidate: 3600 } // Removed for SvelteKit
        });

        if (response.ok) {
            const data = await response.json();
            if (!data || data.error) return null;

            const puzzleDate = data.date ? new Date(data.date) : date;

            return {
                date: puzzleDate,
                formattedDate: format(puzzleDate, 'MMMM d, yyyy'),
                puzzle: data.puzzle,
                solution: data.solution,
                words: data.words,
                definitions: data.definitions,
                number: data.number
            };
        }
    } catch (err) {
        console.error("Worker fetch error:", err);
    }

    return null;
}


