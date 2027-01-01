import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { LibraryKind } from '../models/completion';
import { AnimeSeason, SearchResult, SeasonChart } from '../models/search-result';

@Injectable({ providedIn: 'root' })
export class BrowseApi {
  private http = inject(HttpClient);

  list(type: LibraryKind, list: string) {
    if (list === 'foryou') {
      // Your own date, so For You turns over at your midnight
      const day = new Date().toLocaleDateString('en-CA');
      return this.http.get<SearchResult[]>(`${environment.apiUrl}/api/recommendations/${type}`, {
        params: { day },
      });
    }
    return this.http.get<SearchResult[]>(`${environment.apiUrl}/api/browse`, {
      params: { type, list },
    });
  }

  // One season's anime, from AniList. With no season given, the one airing now.
  animeSeason(when: { season: AnimeSeason; year: number } | null) {
    return this.http.get<SeasonChart>(`${environment.apiUrl}/api/browse/anime-season`, {
      params: when ? { season: when.season, year: when.year } : {},
    });
  }
}