import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { MediaType } from './models/completion';
import { SearchResult } from './models/search-result';

@Injectable({ providedIn: 'root' })
export class BrowseApi {
  private http = inject(HttpClient);

  list(type: MediaType, list: string) {
    return this.http.get<SearchResult[]>(`${environment.apiUrl}/api/browse`, {
      params: { type, list },
    });
  }
}