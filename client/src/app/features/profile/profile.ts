import { Spinner } from '../../shared/spinner/spinner';
import { TypeBadge } from '../../shared/type-badge/type-badge';
import { BadgeShelf } from '../badges/badge-shelf';
import { RecapApi } from '../../services/recap-api';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { ProfileData } from '../../models/profile-data';
import {
  Completion,
  LIBRARY_TABS,
  LibraryKind,
  onTab,
  wordingType,
  MediaType,
  Status,
  detailLink,
  statusLabel,
  statusesFor,
  typeLabel,
} from '../../models/completion';
import { MovieCard } from '../../shared/movie-card/movie-card';
import { ProfileEdit } from '../../shared/profile-edit/profile-edit';
import { EpisodeApi } from '../../services/episode-api';
import { EpisodeGrids } from '../../models/episode';
import { SortMenu } from '../../shared/sort-menu/sort-menu';
import { RatingsApi } from '../../services/ratings-api';
import { CompletionApi } from '../../services/completion-api';
import { SortOption, loadSort, releaseLabel, saveSort, sortItems } from '../../models/sort';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-profile',
  imports: [Spinner, TypeBadge, RouterLink, MovieCard, ProfileEdit, SortMenu, BadgeShelf],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  protected readonly auth = inject(Auth);
  private api = inject(PeopleApi);
  private episodeApi = inject(EpisodeApi);
  private ratings = inject(RatingsApi);
  private library = inject(CompletionApi);
  protected readonly grids = signal<EpisodeGrids>({});

  username = input.required<string>();

  profile = signal<ProfileData | null>(null);
  loading = signal(true);
  notFound = signal(false);
  editing = signal(false);

  protected readonly typeTabs = LIBRARY_TABS;
  protected readonly detailLink = detailLink;
  protected readonly typeLabel = typeLabel;
  protected readonly activeType = signal<LibraryKind>('movie');
  private readonly chosenStatus = signal<Status | null>(null);

  // How many entries of each type this person has, across all lists
  protected readonly typeCounts = computed(() => {
    const all = this.profile()?.completions ?? [];
    return new Map(LIBRARY_TABS.map((t) => [t.kind, all.filter((c) => onTab(c, t.kind)).length]));
  });

  private readonly ofType = computed(() =>
    (this.profile()?.completions ?? []).filter((c) => onTab(c, this.activeType()))
  );

  protected readonly statusTabs = computed(() =>
    statusesFor(this.activeType()).map((s) => ({
      status: s,
      label: statusLabel(wordingType(this.activeType()), s),
      count: this.ofType().filter((c) => c.status === s).length,
    }))
  );

  // Profiles open on Completed unless a visitor picks another list
  protected readonly activeStatus = computed<Status>(() => {
    const picked = this.chosenStatus();
    return picked && statusesFor(this.activeType()).includes(picked) ? picked : 'done';
  });

  // On someone else's profile you can sort by their ratings or by yours
  protected readonly sortOptions = computed<SortOption[]>(() => {
    const p = this.profile();
    const options: SortOption[] = [{ key: 'default', label: 'Recently added' }];
    if (p && !p.isMe) options.push({ key: 'theirs', label: `${p.displayName || '@' + p.username}'s rating` });
    options.push(
      { key: 'mine', label: 'My rating' },
      { key: 'all', label: 'All ratings' },
      { key: 'release', label: releaseLabel(wordingType(this.activeType())) },
      { key: 'title', label: 'Title' }
    );
    return options;
  });

  protected readonly sort = linkedSignal(() =>
    loadSort(`profile:${this.activeType()}`, this.sortOptions())
  );

  protected readonly visible = computed(() => {
    const here = this.ofType().filter((c) => c.status === this.activeStatus());
    const sort = this.sort();
    const isMe = this.profile()?.isMe;
    return sortItems(here, sort, (c) => {
      if (sort.key === 'theirs') return c.rating;
      if (sort.key === 'mine') return isMe ? c.rating : this.library.myRatingOf(c.mediaType, c.externalId);
      if (sort.key === 'all') return this.ratings.averageOf(c);
      if (sort.key === 'release') return c.year;
      return null;
    });
  });

  // Years with a recap, newest first
  private recapApi = inject(RecapApi);
  protected readonly recapYears = signal<number[]>([]);

  constructor() {
    effect((onCleanup) => {
      const name = this.username();
      this.recapYears.set([]);
      const sub = this.recapApi.years(name).subscribe({
        next: (years) => this.recapYears.set(years.slice(0, 4)),
        error: () => this.recapYears.set([]),
      });
      onCleanup(() => sub.unsubscribe());
    });

    effect(() => saveSort(`profile:${this.activeType()}`, this.sort()));

    effect(() => {
      if (this.sort().key === 'all') this.ratings.load(this.ofType());
    });

    effect((onCleanup) => {
      const name = this.username();
      this.loading.set(true);
      this.notFound.set(false);
      this.editing.set(false);
      this.activeType.set('movie');
      this.chosenStatus.set(null);
      this.grids.set({});

      const sub = this.api.profile(name).subscribe({
        next: (data) => {
          // An older server may not send favorites yet, so treat that as none
          this.profile.set({ ...data, favorites: data.favorites ?? [] });
          this.loading.set(false);
        },
        error: () => {
          this.profile.set(null);
          this.notFound.set(true);
          this.loading.set(false);
        },
      });

      const gridSub = this.episodeApi.grids(name).subscribe({
        next: (grids) => this.grids.set(grids),
        error: () => this.grids.set({}),
      });

      onCleanup(() => {
        sub.unsubscribe();
        gridSub.unsubscribe();
      });
    });
  }

  protected switchType(type: LibraryKind) {
    this.activeType.set(type);
    this.chosenStatus.set(null);
  }

  protected switchStatus(status: Status) {
    this.chosenStatus.set(status);
  }

  toggleFollow() {
    if (this.auth.needLogin()) return;
    const p = this.profile();
    if (!p) return;

    const request = p.isFollowing ? this.api.unfollow(p.username) : this.api.follow(p.username);
    request.subscribe({
      next: () =>
        this.profile.set({
          ...p,
          isFollowing: !p.isFollowing,
          followerCount: p.followerCount + (p.isFollowing ? -1 : 1),
        }),
      error: (err) => console.error('Follow action failed', err),
    });
  }

  onSaved(values: { displayName: string; bio: string; favorites: Completion[] }) {
    const p = this.profile();
    if (p) this.profile.set({ ...p, ...values });
    this.editing.set(false);
  }
}