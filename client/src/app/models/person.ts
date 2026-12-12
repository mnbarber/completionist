export interface Person {
  username: string;
  displayName?: string;
  bio?: string;
  isMe?: boolean;
  isFollowing: boolean;
  // Why they're suggested, like "Followed by @sam" or "12 in common"
  reason?: string;
}

export interface PeopleOverview {
  following: Person[];
  mayKnow: Person[];
  similar: Person[];
}