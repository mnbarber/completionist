import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { PeopleOverview, Person } from '../models/person';
import { ProfileData } from '../models/profile-data';
import { FeedItem } from '../models/feed-item';
import { PopularItem } from '../models/popular-item';
import { Completion } from '../models/completion';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PeopleApi {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/api/users`;

  readonly username = signal<string | null>(null);
  readonly displayName = signal<string | null>(null);
  readonly profileLoaded = signal(false);
  // Set when the server couldn't be reached, so the page can say so instead of spinning
  readonly profileError = signal(false);

loadProfile() {
  this.profileError.set(false);
  this.http.get<{ username: string; displayName?: string }>(`${this.baseUrl}/me`).subscribe({
    next: (p) => {
      this.username.set(p.username);
      this.displayName.set(p.displayName || null);
      this.profileLoaded.set(true);
    },
    error: (err) => {
      if (err.status === 404) {
        // Logged in, but no username chosen yet
        this.username.set(null);
        this.displayName.set(null);
        this.profileLoaded.set(true);
      } else {
        console.error('Failed to load profile', err);
        this.profileError.set(true);
      }
    },
  });
}

  clearProfile() {
    this.profileError.set(false);
    this.username.set(null);
    this.displayName.set(null);
    this.profileLoaded.set(false);
  }

  createProfile(username: string) {
    return this.http
      .post<{ username: string }>(`${this.baseUrl}/me`, { username })
      .pipe(tap((p) => this.username.set(p.username)));
  }

  updateProfile(displayName: string, bio: string) {
  return this.http
    .patch<{ username: string; displayName: string; bio: string }>(`${this.baseUrl}/me`, {
      displayName,
      bio,
    })
    .pipe(tap((p) => this.displayName.set(p.displayName || null)));
  }

  search(q: string) {
    return this.http.get<Person[]>(`${this.baseUrl}/search`, { params: { q } });
  }

  feed() {
    return this.http.get<FeedItem[]>(`${environment.apiUrl}/api/feed`);
  }

  saveFavorites(ids: string[]) {
    return this.http.put<Completion[]>(`${this.baseUrl}/me/favorites`, { ids });
  }

  popular() {
    return this.http.get<PopularItem[]>(`${environment.apiUrl}/api/feed/popular`);
  }

  profile(username: string) {
    return this.http.get<ProfileData>(`${this.baseUrl}/${encodeURIComponent(username)}`);
  }

  // Who I follow, friends of friends, and people with similar taste
  overview() {
    return this.http.get<PeopleOverview>(`${this.baseUrl}/me/people`);
  }

  connections(username: string, kind: 'followers' | 'following') {
    return this.http.get<Person[]>(`${this.baseUrl}/${encodeURIComponent(username)}/${kind}`);
  }

  // Deletes my account and everything in it; confirm must be my username
  deleteAccount(confirm: string) {
    return this.http.delete<void>(`${this.baseUrl}/me`, { body: { confirm } });
  }

  follow(username: string) {
    return this.http.post<void>(`${this.baseUrl}/${username}/follow`, {});
  }

  unfollow(username: string) {
    return this.http.delete<void>(`${this.baseUrl}/${username}/follow`);
  }
}