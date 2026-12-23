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
  // Outside scores for movies and shows, when OMDb has them
  scores?: OutsideScores | null;
  // The TMDB collection a movie is part of, like "Harry Potter Collection"
  collection?: { id: string; name: string } | null;
  // A show's seasons, specials last. For anime, as AniList splits them where it can.
  seasons?: DetailSeason[];
  anime?: boolean;
}

export interface DetailSeason {
  seasonNumber: number;
  // An anime season as AniList splits it: just these episodes of the TMDB season
  fromEpisode?: number;
  toEpisode?: number;
  name: string;
  episodeCount: number;
  year: number | null;
  posterUrl: string | null;
}
export interface OutsideScores {
  rottenTomatoes: { score: number; url: string } | null; // percent
  imdb: { score: number; votes: number | null; url: string } | null; // out of 10
  metacritic: { score: number; url: string } | null; // out of 100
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
