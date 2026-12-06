import { Component, computed, inject, signal } from '@angular/core';
import { Completion, MEDIA_TABS, MediaType } from '../models/completion';
import { SearchResult } from '../models/search-result';
import { CompletionApi } from '../completion-api';
import { MovieCard } from '../movie-card/movie-card';
import { MovieForm } from '../movie-form/movie-form';
import { MovieSearch } from '../movie-search/movie-search';

@Component({
  selector: 'app-home',
  imports: [MovieCard, MovieForm, MovieSearch],
  templateUrl: './home.html',
})
export class Home {
  private api = inject(CompletionApi);

  protected readonly tabs = MEDIA_TABS;
  protected readonly activeType = signal<MediaType>('movie');
  protected readonly selected = signal<SearchResult | null>(null);

  protected readonly visible = computed(() =>
    this.api.completions().filter((c) => c.mediaType === this.activeType())
  );

  protected switchTab(type: MediaType) {
    this.activeType.set(type);
    this.selected.set(null);
  }

  protected addCompletion(data: Omit<Completion, 'id'>) {
    this.api.add(data);
    this.selected.set(null);
  }

  protected removeCompletion(id: string) {
    this.api.remove(id);
  }
}