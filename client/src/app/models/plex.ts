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

export interface SyncBatch extends SyncResult {
  done: boolean;
  nextOffset: number;
  since: number;
}