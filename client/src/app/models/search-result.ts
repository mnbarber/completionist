import { MediaType } from './completion';

export interface SearchResult {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  creator: string | null;
  reason?: string | null;
}