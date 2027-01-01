import { Spinner } from '../../shared/spinner/spinner';
import { TypeBadge } from '../../shared/type-badge/type-badge';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { ListForm } from '../../shared/list-form/list-form';
import { ListsApi } from '../../services/lists-api';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { MovieSearch } from '../../shared/movie-search/movie-search';
import { MEDIA_TABS, MediaType, detailLink } from '../../models/completion';
import { ListDetail, ListInput, ListItem, itemKey } from '../../models/list';
import { SearchResult } from '../../models/search-result';
import { Toast } from '../../core/toast';
import { SortMenu } from '../../shared/sort-menu/sort-menu';
import { RatingsApi } from '../../services/ratings-api';
import { CompletionApi } from '../../services/completion-api';
import { SortOption, SortState, sortItems } from '../../models/sort';
import { Auth } from '../../core/auth';

const KIND: Record<MediaType, string> = { movie: 'Movie', tv: 'Show', book: 'Book', game: 'Game' };

@Component({
  selector: 'app-list-page',
  imports: [Spinner, TypeBadge, RouterLink, ListForm, ModalDialog, MovieSearch, SortMenu],
  templateUrl: './list-page.html',
  styleUrl: './list-page.css',
})
export class ListPage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(ListsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly ratings = inject(RatingsApi);
  private readonly library = inject(CompletionApi);

  // From the route: /lists/:id
  readonly id = input.required<string>();

  protected readonly list = signal<ListDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly editing = signal(false);
  protected readonly adding = signal(false);
  protected readonly addType = signal<MediaType>('movie');

  protected readonly typeTabs = MEDIA_TABS;
  protected readonly detailLink = detailLink;
  protected readonly kind = (t: MediaType) => KIND[t];

  protected readonly sortOptions = computed<SortOption[]>(() => [
    { key: 'default', label: this.list()?.ranked ? 'Ranking' : 'List order' },
    { key: 'mine', label: 'My rating' },
    { key: 'all', label: 'All ratings' },
    { key: 'release', label: 'Release date' },
    { key: 'title', label: 'Title' },
  ]);

  // A list's own order is the point of it, so every list opens that way
  protected readonly sort = linkedSignal<string, SortState>({
    source: () => this.id(),
    computation: () => ({ key: 'default', dir: 'asc' }),
  });

  // Ranks and the move buttons only make sense in the author's order
  protected readonly inListOrder = computed(() => {
    const s = this.sort();
    return s.key === 'default' && s.dir === 'asc';
  });

  protected readonly shown = computed(() => {
    const items = this.list()?.items ?? [];
    const sort = this.sort();
    return sortItems(items, sort, (i) => {
      if (sort.key === 'mine') return this.library.myRatingOf(i.mediaType, i.externalId);
      if (sort.key === 'all') return this.ratings.averageOf(i);
      if (sort.key === 'release') return i.year;
      return null;
    });
  });

  // Position in the author's order, for the rank badge when the list is flipped or sorted
  protected rankOf(item: ListItem): number {
    return (this.list()?.items.findIndex((i) => itemKey(i) === itemKey(item)) ?? 0) + 1;
  }

  constructor() {
    effect(() => {
      if (this.sort().key === 'all') this.ratings.load(this.list()?.items ?? []);
    });

    effect((onCleanup) => {
      this.loading.set(true);
      this.notFound.set(false);
      const sub = this.api.get(this.id()).subscribe({
        next: (list) => {
          this.list.set(list);
          this.loading.set(false);
        },
        error: () => {
          this.notFound.set(true);
          this.loading.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected asInput(l: ListDetail): ListInput {
    return { title: l.title, description: l.description, visibility: l.visibility, ranked: l.ranked };
  }

  protected saveEdit(input: ListInput) {
    this.api.update(this.id(), input).subscribe({
      next: (summary) => {
        this.list.update((l) => (l ? { ...l, ...summary } : l));
        this.editing.set(false);
      },
      error: (err) => this.toast.show(err.error?.error ?? 'Could not save.', 'error'),
    });
  }

  protected deleteList() {
    const l = this.list();
    if (!l || !confirm(`Delete "${l.title}"? This cannot be undone.`)) return;
    this.api.remove(l.id).subscribe({
      next: () => void this.router.navigate(['/lists']),
      error: () => this.toast.show('Could not delete that list.', 'error'),
    });
  }

  protected addResult(r: SearchResult) {
    const item: ListItem = {
      mediaType: r.mediaType,
      externalId: r.externalId,
      title: r.title,
      year: r.year ?? null,
      posterUrl: r.posterUrl ?? null,
      creator: r.creator ?? null,
    };
    this.api.addItem(this.id(), item).subscribe({
      next: () => {
        this.list.update((l) => (l ? { ...l, items: [...l.items, item], itemCount: l.itemCount + 1 } : l));
        this.toast.show(`Added ${item.title}`, 'info');
      },
      error: (err) => this.toast.show(err.error?.error ?? 'Could not add that.', 'error'),
    });
  }

  protected removeItem(item: ListItem) {
    this.api.removeItem(this.id(), item).subscribe({
      next: () =>
        this.list.update((l) =>
          l
            ? { ...l, items: l.items.filter((i) => itemKey(i) !== itemKey(item)), itemCount: l.itemCount - 1 }
            : l
        ),
      error: () => this.toast.show('Could not remove that.', 'error'),
    });
  }

  protected move(index: number, delta: -1 | 1) {
    const l = this.list();
    if (!l) return;
    const target = index + delta;
    if (target < 0 || target >= l.items.length) return;

    const items = [...l.items];
    [items[index], items[target]] = [items[target], items[index]];
    this.list.set({ ...l, items });

    this.api.reorder(l.id, items.map(itemKey)).subscribe({
      error: () => this.toast.show('Could not save the new order.', 'error'),
    });
  }

  protected toggleLike() {
    if (this.auth.needLogin()) return;
    const l = this.list();
    if (!l) return;
    const request = l.likedByMe ? this.api.unlike(l.id) : this.api.like(l.id);
    request.subscribe({
      next: (r) => this.list.update((cur) => (cur ? { ...cur, ...r } : cur)),
      error: () => this.toast.show('Could not update that.', 'error'),
    });
  }
}