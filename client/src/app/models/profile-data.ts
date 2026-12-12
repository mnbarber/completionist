import { Completion } from './completion';

export interface ProfileData {
  username: string;
  displayName: string;
  bio: string;
  isMe: boolean;
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
  favorites: Completion[];
  completions: Completion[];
}