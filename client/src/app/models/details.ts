import { MediaType } from './completion';

export interface CreditGroup {
  label: string;
  names: string[];
}

export interface CastMember {
  id?: number; // TMDB person id; older cached details may not have it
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
// Something a person was in, from their TMDB page
export interface PersonCredit {
  mediaType: 'movie' | 'tv';
  externalId: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  role: string | null; // "Neo", or "Director / Writer"
  episodes: number;
}

export interface PersonDetails {
  id: number;
  name: string;
  photoUrl: string | null;
  bio: string;
  knownFor: string | null;
  born: string;
  died: string;
  birthplace: string | null;
  credits: PersonCredit[];
}
