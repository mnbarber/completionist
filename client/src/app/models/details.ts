import { MediaType } from './completion';

export interface CreditGroup {
  label: string;
  names: string[];
}

export interface CastMember {
  name: string;
  role: string | null;
  photoUrl: string | null;
}

export interface Fact {
  label: string;
  value: string;
}

export interface MediaDetails {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year: number | null;
  tagline: string | null;
  posterUrl: string | null;
  description: string;
  genres: string[];
  credits: CreditGroup[];
  cast: CastMember[];
  facts: Fact[];
}