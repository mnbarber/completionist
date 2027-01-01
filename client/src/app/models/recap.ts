import { MediaType } from './completion';

export interface RecapItem {
  id: string;
  mediaType: MediaType;
  externalId: string | null;
  title: string;
  year: number | null;
  posterUrl: string | null;
  rating?: number;
  finishedOn?: string;
}

export interface Recap {
  year: number;
  username: string;
  displayName: string | null;
  isMe: boolean;
  totals: {
    all: number;
    movie: number;
    tv: number;
    book: number;
    game: number;
    episodes: number;
    caughtUp: number; // marked as already seen, not counted as watched
    rewatches: number;
    titles: number;
  };
  minutes: { movies: number; episodes: number };
  months: number[];
  monthEpisodes: number[];
  topMonth: { month: string; finished: number; episodes: number } | null;
  bestDay: { date: string; count: number; items: RecapItem[] } | null;
  streak: { days: number; from: string; to: string } | null;
  first: RecapItem | null;
  last: RecapItem | null;
  topShow: { item: RecapItem; episodes: number } | null;
  binge: { item: RecapItem; date: string; episodes: number } | null;
  ratings: { count: number; average: number | null; distribution: number[] };
  favorites: RecapItem[];
  mostRewatched: { item: RecapItem; times: number } | null;
  hotTake: { item: RecapItem; yours: number; theirs: number; raters: number; diff: number } | null;
  genres: { name: string; count: number }[];
  books: {
    count: number;
    pages: number;
    covers: RecapItem[];
    top: RecapItem | null;
    longest: { item: RecapItem; pages: number } | null;
  } | null;
  games: {
    count: number;
    covers: RecapItem[];
    top: RecapItem | null;
    perfect: number; // finished with every Steam achievement
  } | null;
  // Steam achievements unlocked during the year
  achievements: {
    count: number;
    games: number;
    perfect: number;
    topGame: { name: string; count: number; posterUrl: string | null };
    rarest: { name: string; description: string; icon: string; percent: number; game: string }[];
    wall: { name: string; game: string; icon: string }[];
  } | null;
  badges: { key: string; tier: number; tiered: boolean; name: string; icon: string; tierName: string | null }[];
  persona: { name: string; blurb: string };
}

// The year a recap is "for" right now: last year's until February, then this one
export function recapYear(now = new Date()): number {
  return now.getMonth() <= 1 ? now.getFullYear() - 1 : now.getFullYear();
}

// Recap season: December through January 15, when the home banner shows up
export const isRecapSeason = (now = new Date()) =>
  now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 15);
