import { MediaType } from './completion';
import { ReactionKey } from './review';

export type NotificationType = 'follow' | 'like' | 'reaction';

export interface AppNotification {
  id: string;
  type: NotificationType;
  read: boolean;
  at: string;
  actor: { username: string; displayName: string };
  reactionKey: ReactionKey | null;
  review: { mediaType: MediaType; externalId: string; title?: string } | null;
}
