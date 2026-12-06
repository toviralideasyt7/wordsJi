// API utilities for fetching Wordle data
const API_BASE_URL = 'https://api.wordauditor.com';

// Fetch today's Wordle answer directly from API

// Fetch Wordle answer by ID

// Fetch Wordle answer by date
export async function getWordleByDate(date: string) {
  const response = await fetch(`${API_BASE_URL}/api/date/${date}`);
  if (!response.ok) {
    throw new Error('Failed to fetch Wordle answer');
  }
  return response.json();
}

// Fetch latest Wordle answers

// Search Wordle answers

// Get a random Wordle answer

// Type for Wordle answer data
export interface WordleAnswer {
  id: number;
  date: string;
  solution: string;
  days_since_launch?: number;
  editor?: string;
  content_guide?: string;
  social_image?: string;
  social_image_direct?: string;
  youtube_video_url?: string;
}
