import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { MediaType } from '../models/completion';
import { LikeState, ReactionCount, ReactionKey, Review, ReviewList, ReviewSort } from '../models/review';

@Injectable({ providedIn: 'root' })
export class ReviewsApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/reviews`;

  private url(type: MediaType, id: string) {
    return `${this.base}/${type}/${encodeURIComponent(id)}`;
  }

  list(type: MediaType, id: string, sort: ReviewSort) {
    return this.http.get<ReviewList>(this.url(type, id), { params: { sort } });
  }

  // Every review on one person's library entry, newest first
  forEntry(completionId: string) {
    return this.http.get<Review[]>(`${this.base}/entry/${completionId}`);
  }

  like(reviewId: string) {
    return this.http.post<LikeState>(`${this.base}/like/${reviewId}`, {});
  }

  react(reviewId: string, key: ReactionKey) {
    return this.http.post<{ reactions: ReactionCount[] }>(`${this.base}/react/${reviewId}/${key}`, {});
  }

  unreact(reviewId: string, key: ReactionKey) {
    return this.http.delete<{ reactions: ReactionCount[] }>(`${this.base}/react/${reviewId}/${key}`);
  }

  unlike(reviewId: string) {
    return this.http.delete<LikeState>(`${this.base}/like/${reviewId}`);
  }
}