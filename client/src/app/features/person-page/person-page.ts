import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DetailsApi } from '../../services/details-api';
import { CompletionApi } from '../../services/completion-api';
import { RatingsApi } from '../../services/ratings-api';
import { PersonCredit, PersonDetails } from '../../models/details';
import { detailLink, ratingColor } from '../../models/completion';
import { SortOption, SortState, loadSort, saveSort, sortItems } from '../../models/sort';
import { SortMenu } from '../../shared/sort-menu/sort-menu';
import { TypeBadge } from '../../shared/type-badge/type-badge';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { progressOf } from '../../models/collection';
import { Auth } from '../../core/auth';

type Filter = 'all' | 'movie' | 'tv';

// Long filmographies show this many at a time
const PAGE = 48;

const SORT_OPTIONS: SortOption[] = [
  { key: 'default', label: 'Best known' },
  { key: 'release', label: 'Release date' },
  { key: 'mine', label: 'My rating' },
  { key: 'all', label: 'All ratings' },
  { key: 'title', label: 'Title' },
];

@Component({
  selector: 'app-person-page',
  imports: [Spinner, RouterLink, SortMenu, TypeBadge, ProgressBar],
  templateUrl: './person-page.html',
  styleUrl: './person-page.css',
})
export class PersonPage {
  protected readonly auth = inject(Auth);
  private api = inject(DetailsApi);
  private library = inject(CompletionApi);
  private ratings = inject(RatingsApi);
  private location = inject(Location);

  // From the route: /person/:id
  readonly id = input.required<string>();

  protected readonly person = signal<PersonDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly bioOpen = signal(false);

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;
  protected readonly sortOptions = SORT_OPTIONS;

  // Everyone's sort choice for people pages is remembered together
  protected readonly sort = signal<SortState>(loadSort('person', SORT_OPTIONS));

  protected readonly filter = linkedSignal<string, Filter>({
    source: () => this.id(),
    computation: () => 'all',
  });

  protected readonly shownCount = linkedSignal<unknown, number>({
    source: () => [this.id(), this.filter(), this.sort()],
    computation: () => PAGE,
  });

  protected readonly counts = computed(() => {
    const credits = this.person()?.credits ?? [];
    return {
      all: credits.length,
      movie: credits.filter((c) => c.mediaType === 'movie').length,
      tv: credits.filter((c) => c.mediaType === 'tv').length,
    };
  });

  private readonly sorted = computed(() => {
    const f = this.filter();
    const credits = (this.person()?.credits ?? []).filter((c) => f === 'all' || c.mediaType === f);
    const sort = this.sort();
    return sortItems(credits, sort, (c) => {
      if (sort.key === 'mine') return this.library.myRatingOf(c.mediaType, c.externalId);
      if (sort.key === 'all') return this.ratings.averageOf(c);
      if (sort.key === 'release') return c.year;
      return null;
    });
  });

  // How much of their work you've seen, for whichever tab is open
  protected readonly progress = computed(() => {
    const f = this.filter();
    const credits = (this.person()?.credits ?? []).filter((c) => f === 'all' || c.mediaType === f);
    return progressOf(credits, (t, id) => this.library.statusOf(t, id));
  });

  protected readonly visible = computed(() => this.sorted().slice(0, this.shownCount()));
  protected readonly hasMore = computed(() => this.sorted().length > this.shownCount());

  // "Acting · Born September 2, 1964 in Beirut, Lebanon"
  protected readonly facts = computed(() => {
    const p = this.person();
    if (!p) return [];
    const born = p.born ? `Born ${p.born}${p.birthplace ? ` in ${p.birthplace}` : ''}` : '';
    return [p.knownFor, born, p.died ? `Died ${p.died}` : ''].filter(Boolean) as string[];
  });

  constructor() {
    effect(() => saveSort('person', this.sort()));

    effect(() => {
      if (this.sort().key === 'all') this.ratings.load(this.person()?.credits ?? []);
    });

    effect((onCleanup) => {
      this.loading.set(true);
      this.error.set('');
      this.bioOpen.set(false);
      const sub = this.api.person(this.id()).subscribe({
        next: (p) => {
          this.person.set(p);
          this.loading.set(false);
        },
        error: (err) => {
          this.person.set(null);
          this.error.set(err.error?.error ?? 'Could not load that person right now.');
          this.loading.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected back() {
    this.location.back();
  }

  protected showMore() {
    this.shownCount.update((n) => n + PAGE);
  }

  protected myRating(c: PersonCredit): number | null {
    return this.library.myRatingOf(c.mediaType, c.externalId);
  }

  // Finished but not rated still gets a check, so you can see what you've seen
  protected seen(c: PersonCredit): boolean {
    return this.library.statusOf(c.mediaType, c.externalId) === 'done';
  }

  protected stars(rating: number): string {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }
}
