// Semantle Library - Date calculations and answer lookup
// Epoch: January 29, 2022 (Puzzle #1)

import { format, differenceInDays, subDays } from 'date-fns';
import { getPuzzleDateForGame } from '$lib/puzzle-window';

// Import the secret words list
import { SECRET_WORDS } from '$lib/data/semantle-words';

// Semantle started on January 29, 2022 (Puzzle #1)
const SEMANTLE_EPOCH = new Date(Date.UTC(2022, 0, 29)); // January 29, 2022 UTC

export interface SemantleData {
    word: string;
    puzzleNumber: number;
    formattedDate: string;
    date: Date;
}

/**
 * Calculate the Semantle puzzle number for a given date (UTC)
 */
export function getSemantlePuzzleNumber(date: Date): number {
    // Normalize to midnight local (which is JST if using getJSTToday)
    const normalizedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const startDate = new Date(SEMANTLE_EPOCH.getUTCFullYear(), SEMANTLE_EPOCH.getUTCMonth(), SEMANTLE_EPOCH.getUTCDate());
    const daysDiff = differenceInDays(normalizedDate, startDate);
    return daysDiff;
}

/**
 * Get the Semantle answer for a specific date
 */
export function getSemantleAnswer(date: Date): string | null {
    const puzzleNumber = getSemantlePuzzleNumber(date);
    const index = puzzleNumber; // Removed -1: Word list starts at index 0 which is Puzzle #0 (epoch day)

    if (index < 0 || index >= SECRET_WORDS.length) {
        return null;
    }

    return SECRET_WORDS[index];
}

/**
 * Get full Semantle data for a given date
 */
export function getSemantleDataForDate(date: Date): SemantleData | null {
    const word = getSemantleAnswer(date);
    if (!word) return null;

    const puzzleNumber = getSemantlePuzzleNumber(date);

    // Use UTC components to format the date string to be "timezone independent"
    const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const formattedDate = format(utcDate, 'MMMM d, yyyy');

    return {
        word,
        puzzleNumber,
        formattedDate,
        date
    };
}



/**
 * Get today's Semantle data based on UTC time
 */
export function getTodaySemantleData(): SemantleData | null {
    const today = getPuzzleDateForGame('semantle');
    return getSemantleDataForDate(today);
}



