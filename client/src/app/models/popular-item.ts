import { MediaType } from './completion';

// A title lots of people on Completionist have been finishing lately
export interface PopularItem {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year: number | null;
  creator: string | null;
  posterUrl: string | null;
  people: number;
}
