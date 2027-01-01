import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Collection } from '../models/collection';

@Injectable({ providedIn: 'root' })
export class CollectionsApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/collections`;

  movie(id: string) {
    return this.http.get<Collection>(`${this.base}/movie/${id}`);
  }

  // The series a game belongs to, or null when RAWG doesn't list one
  gameSeries(gameId: string) {
    return this.http.get<Collection | null>(`${this.base}/game/${gameId}`);
  }

  // Every movie collection you've started
  mine() {
    return this.http.get<Collection[]>(`${this.base}/mine`);
  }
}
