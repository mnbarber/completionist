import { MediaType } from './completion';
import { ReactionKey } from './review';

export type NotificationType = 'follow' | 'like' | 'reaction' | 'release';

// Something someone did: followed you, or liked or reacted to your review
export interface PersonNotification {
  id: string;
  type: 'follow' | 'like' | 'reaction';
  read: boolean;
  at: string;
  actor: { username: string; displayName: string };
  reactionKey: ReactionKey | null;
  review: { mediaType: MediaType; externalId: string; title?: string } | null;
}

export interface Release {
  kind: 'season' | 'book' | 'game';
  phase: 'upcoming' | 'out';
  // library: yours or on your want list; author: by someone you read; series: next in a series you play
  reason: 'library' | 'author' | 'series';
  mediaType: MediaType;
  externalId: string | null;
  url: string | null;
  title: string;
  detail: string;
  posterUrl: string | null;
  releaseOn: string | null;
}

// A new season, book or game coming out
export interface ReleaseNotification {
  id: string;
  type: 'release';
  read: boolean;
  at: string;
  release: Release;
}

export type AppNotification = PersonNotification | ReleaseNotification;

// Which release alerts you get
export interface AlertSettings {
  seasons: boolean; // new seasons of shows you watch
  authors: boolean; // new books from authors you read
  series: boolean; // new games in series you play
  wants: boolean; // books and games on your want list coming out
}
