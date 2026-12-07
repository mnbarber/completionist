import { Component, effect, inject, input, signal } from '@angular/core';
import { PeopleApi } from '../people-api';
import { ProfileData } from '../models/profile-data';
import { MovieCard } from '../movie-card/movie-card';
import { ProfileEdit } from '../profile-edit/profile-edit';

@Component({
  selector: 'app-profile',
  imports: [MovieCard, ProfileEdit],
  templateUrl: './profile.html',
})
export class Profile {
  private api = inject(PeopleApi);

  username = input.required<string>();

  profile = signal<ProfileData | null>(null);
  loading = signal(true);
  notFound = signal(false);
  editing = signal(false);

  onSaved(values: { displayName: string; bio: string }) {
    const p = this.profile();
    if (p) this.profile.set({ ...p, ...values });
    this.editing.set(false);
  }

  constructor() {
    effect((onCleanup) => {
      this.editing.set(false);
      const name = this.username();
      this.loading.set(true);
      this.notFound.set(false);

      const sub = this.api.profile(name).subscribe({
        next: (data) => {
          this.profile.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.profile.set(null);
          this.notFound.set(true);
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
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
}