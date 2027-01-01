import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { EpisodeGrids, EpisodeLog, SeasonData, ShowInfo } from '../models/episode';

@Injectable({ providedIn: 'root' })
export class EpisodeApi {
  private http = inject(HttpClient);

  private base(completionId: string) {
    return `${environment.apiUrl}/api/completions/${completionId}/episodes`;
  }

  show(completionId: string) {
    return this.http.get<ShowInfo>(`${this.base(completionId)}/show`);
  }

  season(completionId: string, seasonNumber: number) {
    return this.http.get<SeasonData>(`${this.base(completionId)}/seasons/${seasonNumber}`);
  }

  logs(completionId: string) {
    return this.http.get<EpisodeLog[]>(this.base(completionId));
  }

  // Marks watched. Pass a rating to set it, null to clear it, or leave it out to keep it.
  mark(completionId: string, season: number, episode: number, rating?: number | null) {
    const body = rating === undefined ? {} : { rating };
    return this.http.put<EpisodeLog>(
      `${this.base(completionId)}/seasons/${season}/episodes/${episode}`,
      body
    );
  }

  unmark(completionId: string, season: number, episode: number) {
    return this.http.delete<void>(
      `${this.base(completionId)}/seasons/${season}/episodes/${episode}`
    );
  }

  grids(username: string) {
    return this.http.get<EpisodeGrids>(
      `${environment.apiUrl}/api/grids/${encodeURIComponent(username)}`
    );
  }

  bulk(
    completionId: string,
    body: {
      scope: 'season' | 'show';
      seasonNumber?: number;
      fromEpisode?: number;
      toEpisode?: number;
      watched: boolean;
    }
  ) {
    return this.http.post<EpisodeLog[]>(`${this.base(completionId)}/bulk`, body);
  }
}