import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../people-api';
import { FeedItem } from '../models/feed-item';
import { MovieCard } from '../movie-card/movie-card';

@Component({
  selector: 'app-feed',
  imports: [MovieCard, RouterLink],
  templateUrl: './feed.html',
})
export class Feed implements OnInit {
  private api = inject(PeopleApi);

  items = signal<FeedItem[]>([]);
  loading = signal(true);
  error = signal('');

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
  }
}