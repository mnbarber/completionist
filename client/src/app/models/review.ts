export interface Review {
  id: string;
  watchId: string;
  text: string;
  spoiler: boolean;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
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

export interface LikeState {
  likeCount: number;
  likedByMe: boolean;
}

export type ReviewSort = 'popular' | 'newest' | 'following';