import { Spinner } from '../spinner/spinner';
import { Component, ElementRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { Notifications } from '../../core/notifications';
import { AlertSettings, PersonNotification, Release } from '../../models/notification';
import { REACTIONS } from '../../models/review';
import { detailLink } from '../../models/completion';

@Component({
  selector: 'app-notification-bell',
  imports: [Spinner, RouterLink, NgTemplateOutlet],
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
  protected readonly showSettings = signal(false);

  protected readonly alertOptions: { key: keyof AlertSettings; label: string; hint: string }[] = [
    { key: 'seasons', label: 'New seasons', hint: "Of shows you're watching or have finished" },
    { key: 'authors', label: 'New books', hint: "From authors you've read" },
    { key: 'series', label: 'New games', hint: "In series you've played" },
    { key: 'wants', label: 'Want list releases', hint: 'Books and games on your want list coming out' },
  ];

  protected toggleSettings() {
    const opening = !this.showSettings();
    this.showSettings.set(opening);
    if (opening) this.notes.loadSettings();
  }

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
    this.showSettings.set(false);
  }

  protected onDocumentClick(event: MouseEvent) {
    if (this.isOpen() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  protected readonly detailLink = detailLink;

  protected name(n: PersonNotification): string {
    return n.actor.displayName || '@' + n.actor.username;
  }

  // What happened, after the person's name
  protected action(n: PersonNotification): string {
    const what = n.review?.title ? `your review of ${n.review.title}` : 'your review';
    if (n.type === 'follow') return 'followed you';
    if (n.type === 'like') return `liked ${what}`;
    const emoji = REACTIONS.find((r) => r.key === n.reactionKey)?.emoji ?? '';
    return `reacted ${emoji} to ${what}`;
  }

  // Follows go to their profile; likes and reactions go to the page with your review
  protected link(n: PersonNotification): string[] {
    if (n.review?.externalId) return detailLink(n.review.mediaType, n.review.externalId);
    return ['/u', n.actor.username];
  }

  // The small label above a release: what kind of news it is
  protected tag(r: Release): string {
    if (r.kind === 'season') return r.phase === 'out' ? 'New season' : 'Season announced';
    if (r.kind === 'book') return r.phase === 'out' ? 'New book' : 'Upcoming book';
    return r.phase === 'out' ? 'New game' : 'Upcoming game';
  }

  // What's happening, after the title: " Season 3 premieres Jan 7, 2027", " is out now"...
  protected release(r: Release): string {
    const when = r.phase === 'out' ? 'is out now' : this.comesOut(r);
    if (r.kind === 'season') {
      return r.phase === 'out' ? ` ${r.detail} is out now` : ` ${r.detail} premieres ${this.day(r.releaseOn)}`;
    }
    if (r.reason === 'author') return `, the new book by ${r.detail}, ${when}`;
    if (r.reason === 'series') {
      return r.releaseOn || r.phase === 'out'
        ? `, the next in the series after ${r.detail}, ${when}`
        : ` has been announced, the next in the series after ${r.detail}`;
    }
    return ` from your want list ${when}`;
  }

  private comesOut(r: Release): string {
    return r.releaseOn ? `comes out ${this.day(r.releaseOn)}` : 'is on the way';
  }

  // "Jan 7", or "Jan 7, 2027" when it isn't this year
  private day(iso: string | null): string {
    if (!iso) return 'soon';
    const date = new Date(iso + 'T12:00:00');
    const sameYear = date.getFullYear() === new Date().getFullYear();
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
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
