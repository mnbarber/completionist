export interface SeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
}

export interface ShowInfo {
  name: string;
  overview: string;
  seasons: SeasonSummary[];
}

export interface Episode {
  episodeNumber: number;
  name: string;
  airDate: string | null;
  runtime: number | null;
  aired: boolean;
}

export interface SeasonData {
  seasonNumber: number;
  name: string;
  episodes: Episode[];
}

export interface EpisodeLog {
  seasonNumber: number;
  episodeNumber: number;
  rating?: number;
  watchedAt?: string;
}

// One logged episode: season, episode, and a rating if you gave one
export interface GridCell {
  s: number;
  e: number;
  r?: number | null;
}

export type EpisodeGrids = Record<string, GridCell[]>;