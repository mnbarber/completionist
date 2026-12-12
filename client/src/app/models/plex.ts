export interface PlexStatus {
  connected: boolean;
  serverId: string | null;
  serverName: string | null;
  lastSyncAt: string | null;
  autoSync: boolean;
  hasHistory: boolean;
}

export interface PlexServer {
  id: string;
  name: string;
  owned: boolean;
}

export interface SyncResult {
  movies: number;
  episodes: number;
  newShows: number;
  skipped: number;
  failed: number;
  unmatched: string[];
  earlierUnmatched: number;
}

export interface PlayPrompt {
  id: string;
  kind: 'movie' | 'episode';
  completionId: string;
  title: string;
  subtitle?: string;
  posterUrl?: string;
  playedAt: string;
  stillUrl?: string | null; // episodes: a frame from the episode
  overview?: string; // episodes: the synopsis
}

export interface SyncBatch extends SyncResult {
  done: boolean;
  nextOffset: number;
  since: number;
}