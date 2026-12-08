import { Component, computed, inject, input, signal } from '@angular/core';
import {
  Completion,
  MEDIA_TABS,
  MediaType,
  Status,
  statusLabel,
  statusesFor,
} from '../models/completion';
import { SearchResult } from '../models/search-result';
import { CompletionApi } from '../completion-api';
import { MovieCard } from '../movie-card/movie-card';
import { MovieForm } from '../movie-form/movie-form';
import { MovieSearch } from '../movie-search/movie-search';

@Component({
  selector: 'app-library',
  imports: [MovieCard, MovieForm, MovieSearch],
  templateUrl: './library.html',
})
export class Library {
  private api = inject(CompletionApi);

  mediaType = input.required<MediaType>();

  private readonly chosen = signal<Status | null>(null);
  protected readonly selected = signal<SearchResult | null>(null);
  protected readonly finishing = signal<Completion | null>(null);

  protected readonly label = computed(
    () => MEDIA_TABS.find((t) => t.type === this.mediaType())?.label ?? ''
  );

  // The tab the person picked, or the first tab if they haven't picked one
  protected readonly activeStatus = computed<Status>(() => {
    const list = statusesFor(this.mediaType());
    const picked = this.chosen();
    return picked && list.includes(picked) ? picked : list[0];
  });

  private readonly mine = computed(() =>
    this.api.completions().filter((c) => c.mediaType === this.mediaType())
  );

  protected readonly tabs = computed(() =>
    statusesFor(this.mediaType()).map((s) => ({
      status: s,
      label: statusLabel(this.mediaType(), s),
      count: this.mine().filter((c) => c.status === s).length,
    }))
  );

  protected readonly visible = computed(() =>
    this.mine().filter((c) => c.status === this.activeStatus())
  );

  protected readonly hint = computed(() =>
    this.activeStatus() === 'done'
      ? 'Search for something you finished, then rate it.'
      : `Search and click a result to add it to "${statusLabel(this.mediaType(), this.activeStatus())}".`
  );

  // The finish form expects a search-result shape, so convert the entry being finished
  protected readonly finishingItem = computed<SearchResult | null>(() => {
    const c = this.finishing();
    if (!c) return null;
    return {
      mediaType: c.mediaType,
      externalId: c.externalId ?? '',
      title: c.title,
      year: c.year ?? null,
      posterUrl: c.posterUrl ?? null,
      creator: c.creator ?? null,
    };
  });

  protected switchStatus(status: Status) {
    this.chosen.set(status);
    this.selected.set(null);
    this.finishing.set(null);
  }

  protected pick(result: SearchResult) {
    const status = this.activeStatus();
    if (status === 'done') {
      this.selected.set(result); // opens the rating form
      return;
    }
    this.api.add({
      mediaType: result.mediaType,
      status,
      title: result.title,
      year: result.year ?? undefined,
      creator: result.creator ?? undefined,
      externalId: result.externalId,
      posterUrl: result.posterUrl ?? undefined,
    });
  }

  protected addCompletion(data: Omit<Completion, 'id'>) {
    this.api.add(data);
    this.selected.set(null);
  }

  protected rate(id: string, rating: number) {
    this.api.update(id, { rating });
  }

  protected start(id: string) {
    this.api.update(id, { status: 'current' });
  }

  protected beginFinish(id: string) {
    this.selected.set(null);
    this.finishing.set(this.api.completions().find((c) => c.id === id) ?? null);
  }

  protected finishCompletion(data: Omit<Completion, 'id'>) {
    const c = this.finishing();
    if (!c) return;
    this.api.update(c.id, {
      status: 'done',
      rating: data.rating,
      finishedOn: data.finishedOn,
      rewatch: data.rewatch,
      notes: data.notes,
    });
    this.finishing.set(null);
  }

  protected removeCompletion(id: string) {
    this.api.remove(id);
  }
}