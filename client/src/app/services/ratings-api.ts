import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { MediaType } from '../models/completion';

export interface AverageRating {
  average: number;
  count: number;
}

const BATCH = 1000;

type Ref = { mediaType: MediaType; externalId?: string | null };

@Injectable({ providedIn: 'root' })
export class RatingsApi {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/api/ratings`;

  // Everyone's average rating, keyed by "movie:603". Fills in as pages ask for titles.
  readonly averages = signal<Record<string, AverageRating>>({});

  // Keys already fetched or on the way, so switching tabs doesn't ask twice
  private readonly asked = new Set<string>();

  static key(ref: Ref): string {
    return `${ref.mediaType}:${ref.externalId ?? ''}`;
  }

  averageOf(ref: Ref): number | null {
    return this.averages()[RatingsApi.key(ref)]?.average ?? null;
  }

  // Fetches averages for any of these titles we don't have yet
  load(refs: readonly Ref[]) {
    const fresh = refs.filter((r) => r.externalId && !this.asked.has(RatingsApi.key(r)));
    if (fresh.length === 0) return;

    const items = [...new Map(fresh.map((r) => [RatingsApi.key(r), r])).values()].map((r) => ({
      mediaType: r.mediaType,
      externalId: r.externalId,
    }));
    for (const i of items) this.asked.add(RatingsApi.key(i));

    // The server takes up to 2000 at once; big imported libraries go in batches
    for (let start = 0; start < items.length; start += BATCH) {
      const batch = items.slice(start, start + BATCH);
      this.http
        .post<{ averages: Record<string, AverageRating> }>(`${this.baseUrl}/averages`, { items: batch })
        .subscribe({
          next: ({ averages }) => this.averages.update((all) => ({ ...all, ...averages })),
          // Let a later visit try again
          error: () => batch.forEach((i) => this.asked.delete(RatingsApi.key(i))),
        });
    }
  }
}
