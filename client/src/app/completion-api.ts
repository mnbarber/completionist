import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Completion, MediaType, Status } from './models/completion';
import { environment } from '../environments/environment';
import { SearchResult } from './models/search-result'

@Injectable({ providedIn: 'root' })
export class CompletionApi {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/api/completions`;

  readonly completions = signal<Completion[]>([]);

    // Things added but not yet confirmed by the server, so the UI can react instantly
  private readonly pending = signal(new Map<string, Status>());

  private readonly statuses = computed(
    () =>
      new Map(
        this.completions().map((c) => [this.key(c.mediaType, c.externalId), c.status] as const)
      )
  );

  private key(type: MediaType, externalId?: string) {
    return `${type}:${externalId ?? ''}`;
  }

  statusOf(type: MediaType, externalId: string): Status | null {
    const k = this.key(type, externalId);
    return this.statuses().get(k) ?? this.pending().get(k) ?? null;
  }

  entryFor(type: MediaType, externalId: string): Completion | undefined {
    return this.completions().find((c) => c.mediaType === type && c.externalId === externalId);
  }

  addFromResult(item: SearchResult, status: 'want' | 'current') {
    this.markPending(item, status);
    this.add({
      mediaType: item.mediaType,
      status,
      title: item.title,
      year: item.year ?? undefined,
      creator: item.creator ?? undefined,
      externalId: item.externalId,
      posterUrl: item.posterUrl ?? undefined,
    });
  }

  // For finished entries, which arrive from the rating form
  addCompleted(item: SearchResult, data: Omit<Completion, 'id'>) {
    this.markPending(item, 'done');
    this.add(data);
  }

  private markPending(item: SearchResult, status: Status) {
    this.pending.update((m) => new Map(m).set(this.key(item.mediaType, item.externalId), status));
  }

  load() {
    this.http.get<Completion[]>(this.baseUrl).subscribe({
      next: (data) => this.completions.set(data),
      error: (err) => console.error('Error loading completions:', err),
    });
  }

  add(data: Omit<Completion, 'id'>) {
    this.http.post<Completion>(this.baseUrl, data).subscribe({
      next: (created) => this.completions.update((list) => [created, ...list]),
      error: (err) => console.error('Error adding completion:', err),
    });
  }

  update(
    id: string,
    changes: Partial<Pick<Completion, 'status' | 'rating' | 'finishedOn' | 'rewatch' | 'notes'>>
  ) {
    this.http.patch<Completion>(`${this.baseUrl}/${id}`, changes).subscribe({
      next: (updated) =>
        this.completions.update((list) => list.map((c) => (c.id === id ? updated : c))),
      error: (err) => console.error('Failed to update completion', err),
    });
  }

  remove(id: string) {
    this.http.delete(`${this.baseUrl}/${id}`).subscribe({
      next: () => this.completions.update((list) => list.filter((c) => c.id !== id)),
      error: (err) => console.error('Failed to delete completion', err),
    });
  }

  clear() {
    this.completions.set([]);
    this.pending.set(new Map());
  }
}
