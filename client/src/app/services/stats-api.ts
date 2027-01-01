import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { MediaType } from '../models/completion';
import { Goal } from '../models/goal';

@Injectable({ providedIn: 'root' })
export class StatsApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  episodesPerYear() {
    return this.http.get<{ year: number; count: number }[]>(`${this.base}/api/stats/episodes`);
  }

  goals(year: number) {
    return this.http.get<Goal[]>(`${this.base}/api/goals/${year}`);
  }

  setGoal(year: number, type: MediaType, target: number) {
    return this.http.put<Goal>(`${this.base}/api/goals/${year}/${type}`, { target });
  }

  clearGoal(year: number, type: MediaType) {
    return this.http.delete<void>(`${this.base}/api/goals/${year}/${type}`);
  }
}