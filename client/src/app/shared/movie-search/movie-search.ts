import { Spinner } from '../spinner/spinner';
import { Component, ElementRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { MovieSearchApi } from '../../services/movie-search-api';
import { LibraryKind } from '../../models/completion';
import { SearchResult } from '../../models/search-result';

@Component({
  selector: 'app-movie-search',
  imports: [Spinner, FormsModule],
  templateUrl: './movie-search.html',
  styleUrl: './movie-search.css',
  host: {
    '[class.overlay]': 'overlay()',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'open.set(false)',
  },
})
export class MovieSearch {
  private api = inject(MovieSearchApi);
  private sub?: Subscription;

  private host = inject(ElementRef<HTMLElement>);

  mediaType = input.required<LibraryKind>(); // 'anime' searches anime shows and films
  picked = output<SearchResult>();

  // Show results in a dropdown over the page instead of pushing it down
  overlay = input(false);

  query = '';
  results = signal<SearchResult[]>([]);
  loading = signal(false);
  searched = signal(false);
  error = signal('');

  // Whether the dropdown is showing; results are kept so clicking back in reopens them
  readonly open = signal(true);
  protected readonly hasPanel = computed(
    () => this.loading() || !!this.error() || this.searched() || this.results().length > 0
  );
  protected readonly showPanel = computed(() => this.hasPanel() && (!this.overlay() || this.open()));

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
    this.open.set(true);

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

  protected choose(result: SearchResult) {
    if (this.overlay()) this.open.set(false);
    this.picked.emit(result);
  }

  protected onDocumentClick(event: MouseEvent) {
    if (this.overlay() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}