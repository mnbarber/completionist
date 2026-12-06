import { Completion } from './completion';

export interface ProfileData {
  username: string;
  isMe: boolean;
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
  completions: Completion[];
}