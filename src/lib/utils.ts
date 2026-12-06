import { format, subDays } from 'date-fns';
import { applyDailyRolloverGrace } from '$lib/rollover-grace';

// Wordle launched on June 19, 2021 as puzzle #0. Numbering continues sequentially
// from that date, with the NYT adopting the same sequence when they acquired
// the game. 2022-01-24 is puzzle #220 by this count (219 days after launch, +1).
export const WORDLE_LAUNCH_DATE = new Date('2021-06-19');
export const WORDLE_LAUNCH_NUMBER = 1;

export function getWordleNumber(date: Date): number {
  const timeDiff = date.getTime() - WORDLE_LAUNCH_DATE.getTime();
  const daysDiff = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  return WORDLE_LAUNCH_NUMBER + daysDiff;
}





/**
 * Get today's date in user's local timezone
 * Each user gets their own puzzle that resets at their local midnight
 */
export function getTodayDate(): Date {
  // Get current date in local time
  const now = new Date();

  // Normalize to the start of the day
  now.setHours(0, 0, 0, 0);

  return now;
}


export function formatDate(date: Date): string {
  return format(date, 'MMMM d, yyyy');
}

