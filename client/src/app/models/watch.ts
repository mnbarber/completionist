import { MediaType } from './completion';

export interface Watch {
  id: string;
  completionId: string;
  mediaType: MediaType;
  rating?: number;
  finishedOn?: string;
  rewatch: boolean;
  notes: string;
  createdAt: string;
}

// What you can set when logging or editing a watch (null clears a rating or date)
export interface WatchInput {
  rating?: number | null;
  finishedOn?: string | null;
  rewatch?: boolean;
  notes?: string;
}

// Newest first: dated watches by date, then undated ones by when they were logged
export function sortWatches(watches: Watch[]): Watch[] {
  return [...watches].sort((a, b) => {
    if (a.finishedOn && b.finishedOn && a.finishedOn !== b.finishedOn) {
      return b.finishedOn.localeCompare(a.finishedOn);
    }
    if (a.finishedOn && !b.finishedOn) return -1;
    if (!a.finishedOn && b.finishedOn) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}