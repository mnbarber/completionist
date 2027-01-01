import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { MediaType } from '../models/completion';
import { ListDetail, ListInput, ListItem, ListScope, ListSort, ListSummary } from '../models/list';

@Injectable({ providedIn: 'root' })
export class ListsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/lists`;

  summaries(
    scope: ListScope,
    sort: ListSort,
    containing?: { mediaType: MediaType; externalId: string }
  ) {
    let params = new HttpParams().set('scope', scope).set('sort', sort);
    if (containing) {
      params = params.set('mediaType', containing.mediaType).set('externalId', containing.externalId);
    }
    return this.http.get<ListSummary[]>(this.base, { params });
  }

  get(id: string) {
    return this.http.get<ListDetail>(`${this.base}/${id}`);
  }

  create(input: ListInput) {
    return this.http.post<ListSummary>(this.base, input);
  }

  update(id: string, input: Partial<ListInput>) {
    return this.http.patch<ListSummary>(`${this.base}/${id}`, input);
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  addItem(id: string, item: ListItem) {
    return this.http.post<{ itemCount: number }>(`${this.base}/${id}/items`, item);
  }

  removeItem(id: string, item: { mediaType: MediaType; externalId: string }) {
    return this.http.delete<void>(`${this.base}/${id}/items`, {
      params: { mediaType: item.mediaType, externalId: item.externalId },
    });
  }

  reorder(id: string, keys: string[]) {
    return this.http.put<void>(`${this.base}/${id}/order`, { keys });
  }

  like(id: string) {
    return this.http.post<{ likeCount: number; likedByMe: boolean }>(`${this.base}/${id}/like`, {});
  }

  unlike(id: string) {
    return this.http.delete<{ likeCount: number; likedByMe: boolean }>(`${this.base}/${id}/like`);
  }
}