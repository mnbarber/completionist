import { Spinner } from '../spinner/spinner';
import { Component, ElementRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notifications } from '../notifications';
import { AppNotification } from '../models/notification';
import { REACTIONS } from '../models/review';
import { detailLink } from '../models/completion';

@Component({
  selector: 'app-notification-bell',
  imports: [Spinner, RouterLink],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class NotificationBell {
  protected readonly notes = inject(Notifications);
  private host = inject(ElementRef<HTMLElement>);

  protected readonly isOpen = signal(false);

  protected toggle() {
    if (this.isOpen()) {
      this.close();
    } else {
      this.isOpen.set(true);
      this.notes.open();
    }
  }

  protected close() {
    this.isOpen.set(false);
  }

  protected onDocumentClick(event: MouseEvent) {
    if (this.isOpen() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  protected name(n: AppNotification): string {
    return n.actor.displayName || '@' + n.actor.username;
  }

  // What happened, after the person's name
  protected action(n: AppNotification): string {
    const what = n.review?.title ? `your review of ${n.review.title}` : 'your review';
    if (n.type === 'follow') return 'followed you';
    if (n.type === 'like') return `liked ${what}`;
    const emoji = REACTIONS.find((r) => r.key === n.reactionKey)?.emoji ?? '';
    return `reacted ${emoji} to ${what}`;
  }

  // Follows go to their profile; likes and reactions go to the page with your review
  protected link(n: AppNotification): string[] {
    if (n.review?.externalId) return detailLink(n.review.mediaType, n.review.externalId);
    return ['/u', n.actor.username];
  }

  // "just now", "5m", "3h", "2d", then a date
  protected ago(iso: string): string {
    const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
}
