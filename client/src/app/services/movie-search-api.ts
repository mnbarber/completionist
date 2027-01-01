import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LibraryKind } from '../models/completion';
import { SearchResult } from '../models/search-result';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class MovieSearchApi {
  private http = inject(HttpClient);

  search(type: LibraryKind, query: string) {
    return this.http.get<SearchResult[]>(`${environment.apiUrl}/api/search`, {
      params: { type, q: query },
    });
  }
}