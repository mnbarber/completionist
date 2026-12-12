import { TypeBadge } from '../type-badge/type-badge';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../people-api';
import { FeedItem } from '../models/feed-item';
import { PopularItem } from '../models/popular-item';
import { detailLink, ratingColor, rewatchTag } from '../models/completion';

@Component({
  selector: 'app-feed',
  imports: [TypeBadge, RouterLink],
  templateUrl: './feed.html',
  styleUrl: './feed.css',
})
export class Feed implements OnInit {
  private api = inject(PeopleApi);

  items = signal<FeedItem[]>([]);
  loading = signal(true);
  error = signal('');

  protected readonly popular = signal<PopularItem[]>([]);
  protected readonly popularLoading = signal(true);
  protected readonly popularError = signal('');

  // Each row shows only as many posters as fit on one line, until opened up
  protected readonly friendsOpen = signal(false);
  protected readonly popularOpen = signal(false);

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;
  protected readonly rewatchTag = rewatchTag;

  // Display name if they set one, otherwise their username
  protected readonly name = computed(() => this.api.displayName() || this.api.username() || '');

  ngOnInit() {
    this.api.feed().subscribe({
      next: (data) => {
        this.items.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your feed.');
        this.loading.set(false);
      },
    });

    this.api.popular().subscribe({
      next: (data) => {
        this.popular.set(data);
        this.popularLoading.set(false);
      },
      error: () => {
        this.popularError.set('Could not load what is popular.');
        this.popularLoading.set(false);
      },
    });
  }

  // 3.5 becomes "★★★½"
  protected stars(rating: number): string {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }
}
