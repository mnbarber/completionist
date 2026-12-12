import { MediaType } from './completion';
import { SearchResult } from './search-result';

export type Visibility = 'public' | 'private';
export type ListScope = 'discover' | 'following' | 'mine';
export type ListSort = 'popular' | 'newest';

export interface ListInput {
  title: string;
  description: string;
  visibility: Visibility;
  ranked: boolean;
}

export interface ListItem {
  mediaType: MediaType;
  externalId: string;
  title: string;
  year?: number | null;
  posterUrl?: string | null;
  creator?: string | null;
}

export interface ListSummary {
  id: string;
  title: string;
  description: string;
  visibility: Visibility;
  ranked: boolean;
  itemCount: number;
  previews: string[];
  author: { username: string; displayName: string };
  likeCount: number;
  likedByMe: boolean;
  isMine: boolean;
  updatedAt: string;
  contains?: boolean;
}

export interface ListDetail extends ListSummary {
  items: ListItem[];
}

export function toListItem(r: SearchResult): ListItem {
  return {
    mediaType: r.mediaType,
    externalId: r.externalId,
    title: r.title,
    year: r.year ?? null,
    posterUrl: r.posterUrl ?? null,
    creator: r.creator ?? null,
  };
}

export const itemKey = (i: { mediaType: MediaType; externalId: string }) =>
  `${i.mediaType}:${i.externalId}`;