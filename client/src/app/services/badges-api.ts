import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Badge } from '../models/badge';

@Injectable({ providedIn: 'root' })
export class BadgesApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/badges`;

  forUser(username: string) {
    return this.http.get<{ username: string; badges: Badge[] }>(`${this.base}/user/${encodeURIComponent(username)}`);
  }

  newOnes() {
    return this.http.get<{ firstTime: boolean; badges: Badge[] }>(`${this.base}/me/new`);
  }

  markSeen() {
    return this.http.post<void>(`${this.base}/me/seen`, {});
  }
}
