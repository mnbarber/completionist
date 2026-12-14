import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { MediaType } from './models/completion';
import { SearchResult } from './models/search-result';

@Injectable({ providedIn: 'root' })
export class BrowseApi {
  private http = inject(HttpClient);

  list(type: MediaType, list: string) {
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
}