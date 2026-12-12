export interface Review {
  id: string;
  watchId: string;
  text: string;
  spoiler: boolean;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  reactions?: ReactionCount[]; // missing from an older server
  isMine: boolean;
  author: { username: string; displayName: string };
  rating?: number;
  watchedOn?: string;
  rewatch: boolean;
}

export interface ReviewList {
  reviews: Review[];
  mine: Review[];
  canReview: boolean;
}

export type ReactionKey = 'love' | 'laugh' | 'wow' | 'sad' | 'fire' | 'clap' | 'think' | 'eyes' | 'pregnant';

export interface ReactionCount {
  key: ReactionKey;
  count: number;
  mine: boolean;
}

// The emoji people can react with, in the order they show
export const REACTIONS: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: 'love', emoji: '❤️', label: 'Love' },
  { key: 'laugh', emoji: '😂', label: 'Funny' },
  { key: 'wow', emoji: '😮', label: 'Wow' },
  { key: 'sad', emoji: '😢', label: 'Sad' },
  { key: 'fire', emoji: '🔥', label: 'Fire' },
  { key: 'clap', emoji: '👏', label: 'Applause' },
  { key: 'think', emoji: '🤔', label: 'Hmm' },
  { key: 'eyes', emoji: '👀', label: 'Eyes' },
  { key: 'pregnant', emoji: '🫃', label: 'Pregnant man' },
];

export interface LikeState {
  likeCount: number;
  likedByMe: boolean;
}

export type ReviewSort = 'popular' | 'newest' | 'following';