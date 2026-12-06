export type MediaType = 'movie' | 'tv' | 'book' | 'game';

export const MEDIA_TABS: { type: MediaType; label: string }[] = [
  { type: 'movie', label: 'Movies' },
  { type: 'tv', label: 'TV' },
  { type: 'book', label: 'Books' },
  { type: 'game', label: 'Games' },
];

export interface Completion {
  id: string;
  mediaType: MediaType;
  title: string;
  year?: number;
  creator?: string;
  rating: number;
  finishedOn: string;
  notes?: string;
  externalId?: string;
  posterUrl?: string;
}