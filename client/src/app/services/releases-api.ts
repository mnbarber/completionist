import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { UpcomingResponse } from '../models/releases';

@Injectable({ providedIn: 'root' })
export class ReleasesApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/releases`;

  upcoming(refresh = false) {
    const params = refresh ? new HttpParams().set('refresh', '1') : undefined;
    return this.http.get<UpcomingResponse>(`${this.base}/upcoming`, { params });
  }
}
