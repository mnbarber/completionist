import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Recap } from '../models/recap';

@Injectable({ providedIn: 'root' })
export class RecapApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/recap`;

  // Years someone has enough logged for a recap, newest first
  years(username: string) {
    return this.http.get<number[]>(`${this.base}/${encodeURIComponent(username)}`);
  }

  get(username: string, year: number) {
    return this.http.get<Recap>(`${this.base}/${encodeURIComponent(username)}/${year}`);
  }
}
