import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  BROWSE_LISTS,
  Completion,
  MEDIA_TABS,
  MediaType,
  Status,
  statusLabel,
} from '../models/completion';
import { SearchResult } from '../models/search-result';
import { BrowseApi } from '../browse-api';
import { CompletionApi } from '../completion-api';
import { MovieForm } from '../movie-form/movie-form';

@Component({
  selector: 'app-browse',
  imports: [MovieForm],
  templateUrl: './browse.html',
  styleUrl: './browse.css',
})
export class Browse {
  private browseApi = inject(BrowseApi);
  private library = inject(CompletionApi);

  protected readonly typeTabs = MEDIA_TABS;
  protected readonly label = statusLabel;

  protected readonly activeType = signal<MediaType>('movie');
  protected readonly chosenList = signal<string | null>(null);
  protected readonly selected = signal<SearchResult | null>(null);

  protected readonly items = signal<SearchResult[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  // Things added from this page, shown right away before the server confirms
  private readonly pending = signal(new Map<string, Status>());

  protected readonly lists = computed(() => BROWSE_LISTS[this.activeType()]);

  protected readonly activeList = computed(() => {
    const lists = this.lists();
    const picked = this.chosenList();
    return lists.find((l) => l.id === picked)?.id ?? lists[0].id;
  });

  // What the person already has, keyed by type and TMDB/Open Library/RAWG id
  private readonly owned = computed(
    () =>
      new Map(
        this.library
          .completions()
          .map((c) => [this.key(c.mediaType, c.externalId), c.status] as const)
      )
  );

  constructor() {
    effect((onCleanup) => {
      const type = this.activeType();
      const list = this.activeList();

      this.loading.set(true);
      this.error.set('');
      this.items.set([]);

      const sub = this.browseApi.list(type, list).subscribe({
        next: (data) => {
          this.items.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load this list. Please try again.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  private key(type: MediaType, externalId?: string) {
    return `${type}:${externalId ?? ''}`;
  }

  protected statusOf(item: SearchResult): Status | null {
    const k = this.key(item.mediaType, item.externalId);
    return this.owned().get(k) ?? this.pending().get(k) ?? null;
  }

  protected switchType(type: MediaType) {
    this.activeType.set(type);
    this.chosenList.set(null);
  }

  protected addTo(item: SearchResult, status: 'want' | 'current') {
    this.markPending(item, status);
    this.library.add({
      mediaType: item.mediaType,
      status,
      title: item.title,
      year: item.year ?? undefined,
      creator: item.creator ?? undefined,
      externalId: item.externalId,
      posterUrl: item.posterUrl ?? undefined,
    });
  }

  protected addCompleted(data: Omit<Completion, 'id'>) {
    const item = this.selected();
    if (item) this.markPending(item, 'done');
    this.library.add(data);
    this.selected.set(null);
  }

  private markPending(item: SearchResult, status: Status) {
    this.pending.update((m) => new Map(m).set(this.key(item.mediaType, item.externalId), status));
  }
}