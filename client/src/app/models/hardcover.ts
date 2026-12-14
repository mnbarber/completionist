export interface HardcoverStatus {
  connected: boolean;
  username: string | null;
  lastSyncAt: string | null;
  autoSync: boolean;
  unmatched: string[]; // titles we couldn't find in Google Books
}

export interface HardcoverResult {
  added: number; // new books in your library
  moved: number; // books that moved along, like Want to read -> Reading
  reads: number; // finished reads logged
  unchanged: number;
  failed: number;
  unmatched: string[];
}

export interface HardcoverBatch extends HardcoverResult {
  done: boolean;
  nextOffset: number;
}
