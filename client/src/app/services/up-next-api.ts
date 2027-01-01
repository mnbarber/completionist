import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { UpNextItem } from '../models/up-next';

@Injectable({ providedIn: 'root' })
export class UpNextApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/up-next`;

  list() {
    return this.http.get<UpNextItem[]>(this.base);
  }

  forShow(completionId: string) {
    const params = new HttpParams().set('completionId', completionId);
    return this.http.get<UpNextItem[]>(this.base, { params });
  }
}
