import { MediaType } from './completion';

export interface SearchResult {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  creator: string | null;
  reason?: string | null;
  // Anime charts come from AniList: what it says about the entry, shown on the tile. An entry
  // TMDB doesn't have yet has an empty externalId and can't be logged.
  anime?: AnimeInfo;
}

export interface AnimeInfo {
  id: number;
  title: string;
  cover: string | null;
  color: string | null;
  format: 'TV' | 'TV_SHORT' | 'ONA' | 'MOVIE' | string;
  episodes: number | null;
  score: number | null;
  studio: string | null;
  genres: string[];
  season: string | null;
  next: { episode: number; at: number } | null;
  url: string;
}

export type AnimeSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface SeasonChart {
  season: AnimeSeason;
  year: number;
  items: SearchResult[];
}