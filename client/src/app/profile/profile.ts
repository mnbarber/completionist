import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../people-api';
import { ProfileData } from '../models/profile-data';
import {
  Completion,
  MEDIA_TABS,
  MediaType,
  Status,
  detailLink,
  statusLabel,
  statusesFor,
  typeLabel,
} from '../models/completion';
import { MovieCard } from '../movie-card/movie-card';
import { ProfileEdit } from '../profile-edit/profile-edit';
import { EpisodeApi } from '../episode-api';
import { EpisodeGrids } from '../models/episode';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, MovieCard, ProfileEdit],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private api = inject(PeopleApi);
  private episodeApi = inject(EpisodeApi);
  protected readonly grids = signal<EpisodeGrids>({});

  username = input.required<string>();

  profile = signal<ProfileData | null>(null);
  loading = signal(true);
  notFound = signal(false);
  editing = signal(false);

  protected readonly typeTabs = MEDIA_TABS;
  protected readonly detailLink = detailLink;
  protected readonly typeLabel = typeLabel;
  protected readonly activeType = signal<MediaType>('movie');
  private readonly chosenStatus = signal<Status | null>(null);

  // How many entries of each type this person has, across all lists
  protected readonly typeCounts = computed(() => {
    const counts = new Map<MediaType, number>();
    for (const c of this.profile()?.completions ?? []) {
      counts.set(c.mediaType, (counts.get(c.mediaType) ?? 0) + 1);
    }
    return counts;
  });

  private readonly ofType = computed(() =>
    (this.profile()?.completions ?? []).filter((c) => c.mediaType === this.activeType())
  );

  protected readonly statusTabs = computed(() =>
    statusesFor(this.activeType()).map((s) => ({
      status: s,
      label: statusLabel(this.activeType(), s),
      count: this.ofType().filter((c) => c.status === s).length,
    }))
  );

  // Profiles open on Completed unless a visitor picks another list
  protected readonly activeStatus = computed<Status>(() => {
    const picked = this.chosenStatus();
    return picked && statusesFor(this.activeType()).includes(picked) ? picked : 'done';
  });

  protected readonly visible = computed(() =>
    this.ofType().filter((c) => c.status === this.activeStatus())
  );

  constructor() {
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

  protected switchType(type: MediaType) {
    this.activeType.set(type);
    this.chosenStatus.set(null);
  }

  protected switchStatus(status: Status) {
    this.chosenStatus.set(status);
  }

  toggleFollow() {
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