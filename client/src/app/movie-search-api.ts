import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { MediaType } from './models/completion';
import { SearchResult } from './models/search-result';

@Injectable({ providedIn: 'root' })
export class MovieSearchApi {
  private http = inject(HttpClient);

  search(type: MediaType, query: string) {
    return this.http.get<SearchResult[]>('http://localhost:3000/api/search', {
      params: { type, q: query },
    });
  }
}