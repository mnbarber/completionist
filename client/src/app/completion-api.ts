import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Completion } from './models/completion';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class CompletionApi {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/api/completions`;

  readonly completions = signal<Completion[]>([]);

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
    changes: Partial<Pick<Completion, 'status' | 'rating' | 'finishedOn' | 'notes'>>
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
  }
}
