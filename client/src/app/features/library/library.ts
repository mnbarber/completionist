import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, inject, input, signal, effect, linkedSignal } from '@angular/core';
import {
  Completion,
  EntryChanges,
  LIBRARY_TABS,
  LibraryKind,
  MediaType,
  onTab,
  wordingType,
  Status,
  statusLabel,
  statusesFor,
  watchNoun,
} from '../../models/completion';
import { SearchResult } from '../../models/search-result';
import { CompletionApi } from '../../services/completion-api';
import { Toast } from '../../core/toast';
import { MovieCard } from '../../shared/movie-card/movie-card';
import { MovieForm } from '../../shared/movie-form/movie-form';
import { MovieSearch } from '../../shared/movie-search/movie-search';
import { EpisodeApi } from '../../services/episode-api';
import { PeopleApi } from '../../services/people-api';
import { EpisodeGrids } from '../../models/episode';
import { WatchHistory } from '../../shared/watch-history/watch-history';
import { LogAgain } from '../../shared/log-again/log-again';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { SortMenu } from '../../shared/sort-menu/sort-menu';
import { RatingsApi } from '../../services/ratings-api';
import { SortOption, loadSort, releaseLabel, saveSort, sortItems } from '../../models/sort';
import { SteamSync } from '../../services/steam-sync';
import { AchievementMap } from '../../models/steam';

@Component({
  selector: 'app-library',
  imports: [Spinner, MovieCard, MovieForm, MovieSearch, WatchHistory, LogAgain, ModalDialog, SortMenu],
  templateUrl: './library.html',
  styleUrl: './library.css',
})
export class Library {
  protected readonly api = inject(CompletionApi);
  private toast = inject(Toast);
  private ratings = inject(RatingsApi);

  kind = input.required<LibraryKind>(); // from the route

  // Wording follows shows on the Anime tab
  private readonly mediaType = computed<MediaType>(() => wordingType(this.kind()));

  private readonly chosen = signal<Status | null>(null);
  protected readonly selected = signal<SearchResult | null>(null);
  protected readonly finishing = signal<Completion | null>(null);
  protected readonly historyId = signal<string | null>(null);
  protected readonly rewatching = signal<Completion | null>(null);

  protected readonly loaded = this.api.loaded;

  protected readonly label = computed(
    () => LIBRARY_TABS.find((t) => t.kind === this.kind())?.label ?? ''
  );

  protected readonly activeStatus = computed<Status>(() => {
    const list = statusesFor(this.kind());
    const picked = this.chosen();
    return picked && list.includes(picked) ? picked : list[0];
  });

  private readonly mine = computed(() =>
    this.api.completions().filter((c) => onTab(c, this.kind()))
  );

  protected readonly tabs = computed(() =>
    statusesFor(this.kind()).map((s) => ({
      status: s,
      label: statusLabel(this.mediaType(), s),
      count: this.mine().filter((c) => c.status === s).length,
    }))
  );

  protected readonly sortOptions = computed<SortOption[]>(() => [
    { key: 'default', label: 'Recently added' },
    { key: 'mine', label: 'My rating' },
    { key: 'all', label: 'All ratings' },
    { key: 'release', label: releaseLabel(this.mediaType()) },
    { key: 'title', label: 'Title' },
  ]);

  // Each media page remembers its own sort
  protected readonly sort = linkedSignal(() =>
    loadSort(`library:${this.kind()}`, this.sortOptions())
  );

  protected readonly visible = computed(() => {
    const here = this.mine().filter((c) => c.status === this.activeStatus());
    const sort = this.sort();
    return sortItems(here, sort, (c) => {
      if (sort.key === 'mine') return c.rating;
      if (sort.key === 'all') return this.ratings.averageOf(c);
      if (sort.key === 'release') return c.year;
      return null;
    });
  });

  protected readonly hint = computed(() => {
    const type = this.mediaType();
    if (this.activeStatus() === 'done') {
      return `Search for something you finished, then rate it. Finished it before? Pick it again to log another ${watchNoun(type)}.`;
    }
    return `Search and click a result to add it to "${statusLabel(type, this.activeStatus())}".`;
  });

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

  // The entry whose watch history is open, if any
  protected readonly historyEntry = computed(
    () => this.api.completions().find((c) => c.id === this.historyId()) ?? null
  );

  // One popup serves all four flows, so it's open whenever any of them is active
  protected readonly modalOpen = computed(
    () => !!(this.rewatching() || this.finishing() || this.selected() || this.historyEntry())
  );

  protected readonly modalLabel = computed(() => {
    if (this.historyEntry()) return 'Watch history';
    if (this.finishing()) return 'Mark as finished';
    return 'Log it';
  });

  protected closeModal() {
    this.rewatching.set(null);
    this.finishing.set(null);
    this.selected.set(null);
    this.historyId.set(null);
  }

  protected switchStatus(status: Status) {
    this.chosen.set(status);
    this.selected.set(null);
    this.finishing.set(null);
    this.historyId.set(null);
  }

    protected pick(result: SearchResult) {
    // Includes things that are still saving, so a quick double click can't add twice
    const existing = this.api.statusOf(result.mediaType, result.externalId);
    const status = this.activeStatus();

    if (existing === 'done') {
      const entry = this.api.entryFor(result.mediaType, result.externalId);
      if (entry && status === 'done') {
        this.rewatching.set(entry); // finished it before: log another time through
      } else {
        this.toast.show(
          `"${result.title}" is already completed. Pick it on the Completed tab to log another ${watchNoun(result.mediaType)}.`
        );
      }
      return;
    }

    if (existing) {
      this.toast.show(
        `"${result.title}" is already in "${statusLabel(result.mediaType, existing)}".`
      );
      return;
    }

    if (status === 'done') {
      this.selected.set(result); // opens the rating form
      return;
    }
    // The Anime tab mixes shows and films, and films can't be in progress
    if (status === 'current' && result.mediaType === 'movie') {
      this.api.addFromResult(result, 'want');
      this.toast.show(`"${result.title}" is a film, so it went in Want to watch.`);
      return;
    }
    this.api.addFromResult(result, status);
  }

  protected addCompletion(data: Omit<Completion, 'id'>) {
    this.api.addCompleted(
      {
        mediaType: data.mediaType,
        externalId: data.externalId ?? '',
        title: data.title,
        year: data.year ?? null,
        posterUrl: data.posterUrl ?? null,
        creator: data.creator ?? null,
      },
      data
    );
    this.selected.set(null);
  }

  protected start(id: string) {
    this.api.update(id, { status: 'current' });
  }

  protected beginFinish(id: string) {
    this.selected.set(null);
    this.rewatching.set(null);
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
      review: data.review,
      spoiler: data.spoiler,
    });
    this.finishing.set(null);
  }

  private episodeApi = inject(EpisodeApi);
  private people = inject(PeopleApi);

  protected readonly grids = signal<EpisodeGrids>({});
  private steam = inject(SteamSync);
  protected readonly achievements = signal<AchievementMap>({});

  constructor() {
    effect(() => saveSort(`library:${this.kind()}`, this.sort()));

    // Everyone's ratings are only fetched once someone sorts by them
    effect(() => {
      if (this.sort().key === 'all') this.ratings.load(this.mine());
    });

    effect((onCleanup) => {
      const name = this.people.username();

      // Only Shows and Anime have episode grids
      if (this.mediaType() !== 'tv' || !name) {
        this.grids.set({});
        return;
      }

      const sub = this.episodeApi.grids(name).subscribe({
        next: (grids) => this.grids.set(grids),
        error: () => this.grids.set({}),
      });
      onCleanup(() => sub.unsubscribe());
    });

    // Only the Games page has achievements. They reload after a Steam sync changes them.
    effect((onCleanup) => {
      this.steam.version();
      if (this.mediaType() !== 'game') {
        this.achievements.set({});
        return;
      }
      const sub = this.steam.achievements().subscribe({
        next: (map) => this.achievements.set(map),
        error: () => this.achievements.set({}),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected rate(id: string, rating: number) {
    const entry = this.api.completions().find((c) => c.id === id);
    if (entry && entry.status !== 'done') {
      // Rating straight from Want or Currently counts as finishing it today
      this.api.update(
        id,
        { status: 'done', rating, finishedOn: new Date().toLocaleDateString('en-CA') },
        `Rated "${entry.title}" and moved it to Completed.`
      );
      return;
    }
    this.api.update(id, { rating });
  }

  protected removeCompletion(id: string) {
    this.api.remove(id);
  }
}