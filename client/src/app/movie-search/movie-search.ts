import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { MovieSearchApi } from '../movie-search-api';
import { MediaType } from '../models/completion';
import { SearchResult } from '../models/search-result';

@Component({
  selector: 'app-movie-search',
  imports: [FormsModule],
  templateUrl: './movie-search.html',
  styleUrl: './movie-search.css',
})
export class MovieSearch {
  private api = inject(MovieSearchApi);
  private sub?: Subscription;

  mediaType = input.required<MediaType>();
  picked = output<SearchResult>();

  query = '';
  results = signal<SearchResult[]>([]);
  loading = signal(false);
  searched = signal(false);
  error = signal('');

  constructor() {
    // Start fresh whenever the tab changes
    effect(() => {
      this.mediaType();
      this.sub?.unsubscribe();
      this.query = '';
      this.results.set([]);
      this.searched.set(false);
      this.loading.set(false);
      this.error.set('');
    });
  }

  search() {
    const q = this.query.trim();
    if (!q) return;

    this.loading.set(true);
    this.error.set('');

    this.sub?.unsubscribe();
    this.sub = this.api.search(this.mediaType(), q).subscribe({
      next: (data) => {
        this.results.set(data);
        this.searched.set(true);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Search failed. Try again.');
        this.loading.set(false);
      },
    });
  }
}