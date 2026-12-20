import { Spinner } from '../spinner/spinner';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BROWSE_LISTS,
  Completion,
  MEDIA_TABS,
  MediaType,
  detailLink,
  statusLabel,
  watchNoun
} from '../models/completion';
import { SearchResult } from '../models/search-result';
import { BrowseApi } from '../browse-api';
import { CompletionApi } from '../completion-api';
import { MovieForm } from '../movie-form/movie-form';
import { LogAgain } from '../log-again/log-again';
import { ModalDialog } from '../modal-dialog/modal-dialog';
import { Auth } from '../auth';

@Component({
  selector: 'app-browse',
  imports: [Spinner, MovieForm, RouterLink, LogAgain, ModalDialog],
  templateUrl: './browse.html',
  styleUrl: './browse.css',
})
export class Browse {
  protected readonly auth = inject(Auth);
  private browseApi = inject(BrowseApi);
  private library = inject(CompletionApi);

  protected readonly typeTabs = MEDIA_TABS;
  protected readonly label = statusLabel;
  protected readonly detailLink = detailLink;

  protected readonly activeType = signal<MediaType>('movie');
  protected readonly chosenList = signal<string | null>(null);
  protected readonly selected = signal<SearchResult | null>(null);

  protected readonly items = signal<SearchResult[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly noun = watchNoun;
  protected readonly relog = signal<Completion | null>(null);

  protected readonly modalOpen = computed(() => !!(this.relog() || this.selected()));
  protected readonly modalLabel = computed(() => (this.relog() ? 'Log another' : 'Log it'));

  protected closeModal() {
    this.relog.set(null);
    this.selected.set(null);
  }

  protected beginRelog(item: SearchResult) {
    if (this.auth.needLogin()) return;
    this.relog.set(this.library.entryFor(item.mediaType, item.externalId) ?? null);
  }

  // For You is built from your own ratings, so guests don't get it
  protected readonly lists = computed(() =>
    BROWSE_LISTS[this.activeType()].filter((l) => l.id !== 'foryou' || this.auth.user())
  );

  protected readonly activeList = computed(() => {
    const lists = this.lists();
    const picked = this.chosenList();
    return lists.find((l) => l.id === picked)?.id ?? lists[0].id;
  });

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

  protected statusOf(item: SearchResult) {
    return this.library.statusOf(item.mediaType, item.externalId);
  }

  protected switchType(type: MediaType) {
    this.activeType.set(type);
    this.chosenList.set(null);
  }

  protected addTo(item: SearchResult, status: 'want' | 'current') {
    if (this.auth.needLogin()) return;
    this.library.addFromResult(item, status);
  }

  protected addCompleted(data: Omit<Completion, 'id'>) {
    const item = this.selected();
    if (item) this.library.addCompleted(item, data);
    this.selected.set(null);
  }
}