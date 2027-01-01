import { Spinner } from '../spinner/spinner';
import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { MovieSearchApi } from '../../services/movie-search-api';
import { MediaType, detailLink } from '../../models/completion';
import { SearchResult } from '../../models/search-result';

interface Group {
  type: MediaType;
  label: string;
  items: SearchResult[];
}

const TYPES: { type: MediaType; label: string }[] = [
  { type: 'movie', label: 'Movies' },
  { type: 'tv', label: 'Shows' },
  { type: 'book', label: 'Books' },
  { type: 'game', label: 'Games' },
];

const PER_TYPE = 4;

@Component({
  selector: 'app-nav-search',
  imports: [Spinner, RouterLink],
  templateUrl: './nav-search.html',
  styleUrl: './nav-search.css',
})
export class NavSearch {
  private readonly searchApi = inject(MovieSearchApi);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  private readonly terms = new Subject<string>();
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('field');

  // Collapsed, the search is just a magnifying glass; clicking it opens the field
  protected readonly expanded = signal(false);

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly groups = signal<Group[]>([]);
  protected readonly detailLink = detailLink;

  constructor() {
    this.terms
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        tap((q) => this.loading.set(q.length >= 2)),
        switchMap((q) => {
          if (q.length < 2) return of(null);
          // One search per media type at the same time; a failure in one
          // type just shows nothing for it instead of breaking the rest
          return forkJoin(
            TYPES.map((t) =>
              this.searchOne(t.type, q).pipe(catchError(() => of([] as SearchResult[])))
            )
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((all) => {
        this.loading.set(false);
        if (!all) {
          this.groups.set([]);
          return;
        }
        this.groups.set(
          TYPES.map((t, i) => ({ ...t, items: all[i].slice(0, PER_TYPE) })).filter(
            (g) => g.items.length > 0
          )
        );
      });
  }

  // >>> The one line to match to your own search service <<<
  private searchOne(type: MediaType, q: string): Observable<SearchResult[]> {
    return this.searchApi.search(type, q);
  }

  protected onInput(event: Event) {
    const value = (event.target as HTMLInputElement).value.trim();
    this.query.set(value);
    this.open.set(true);
    this.terms.next(value);
  }

  protected onEnter() {
    const first = this.groups()[0]?.items[0];
    if (!first) return;
    const link = detailLink(first.mediaType, first.externalId);
    void (typeof link === 'string' ? this.router.navigateByUrl(link) : this.router.navigate(link));
    this.close();
  }

  protected close() {
    this.open.set(false);
    this.query.set('');
    this.groups.set([]);
    this.terms.next('');
    this.expanded.set(false);
  }

  protected toggle() {
    if (this.expanded()) {
      this.close();
      return;
    }
    this.expanded.set(true);
    // Wait for the field to become visible before focusing it
    setTimeout(() => this.input().nativeElement.focus());
  }

  // Tabbing away from an empty search folds it back up
  protected onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    if (!this.query()) this.close();
  }

  // Clicking anywhere outside closes the results, and folds the search up if it's empty
  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent) {
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.open.set(false);
    if (!this.query()) this.expanded.set(false);
  }
}