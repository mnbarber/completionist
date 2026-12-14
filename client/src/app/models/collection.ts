import { MediaType, Status } from './completion';

export interface CollectionPart {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  released: boolean; // announced films show up but don't count toward the total
}

// A TMDB movie collection ("Harry Potter Collection") or a RAWG game series
export interface Collection {
  kind: 'movie' | 'game';
  id: string;
  name: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  parts: CollectionPart[];
}

export interface Progress {
  done: number;
  total: number;
  percent: number; // 0 to 100, rounded down so 99.6% never shows as 100
  complete: boolean;
}

// How far through a set of things you are. Only released things count, but if you've
// somehow finished an unreleased one (an early screening?) it still counts for you.
export function progressOf(
  parts: { mediaType: MediaType; externalId: string; released?: boolean }[],
  statusOf: (type: MediaType, externalId: string) => Status | null
): Progress {
  let done = 0;
  let total = 0;
  for (const p of parts) {
    const finished = statusOf(p.mediaType, p.externalId) === 'done';
    if (p.released === false && !finished) continue;
    total++;
    if (finished) done++;
  }
  return {
    done,
    total,
    percent: total ? Math.floor((done / total) * 100) : 0,
    complete: total > 0 && done === total,
  };
}
