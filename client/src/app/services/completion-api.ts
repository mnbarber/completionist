import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Completion, EntryChanges, MediaType, Status, resumeStatus } from '../models/completion';
import { SearchResult } from '../models/search-result';
import { Watch, WatchInput } from '../models/watch';
import { Toast } from '../core/toast';
import { tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class CompletionApi {
  private http = inject(HttpClient);
  private toast = inject(Toast);
  private baseUrl = `${environment.apiUrl}/api/completions`;

  readonly completions = signal<Completion[]>([]);
  readonly watches = signal<Watch[]>([]);
  // False until the library has come back from the server the first time
  readonly loaded = signal(false);

  // Things added but not yet confirmed by the server, so the UI can react instantly
  private readonly pending = signal(new Map<string, Status>());

  private readonly statuses = computed(
    () =>
      new Map(
        this.completions().map((c) => [this.key(c.mediaType, c.externalId), c.status] as const)
      )
  );

  // Your rating for each title, keyed like statuses, so other people's lists can sort by it
  private readonly ratings = computed(
    () =>
      new Map(
        this.completions()
          .filter((c) => c.rating)
          .map((c) => [this.key(c.mediaType, c.externalId), c.rating!] as const)
      )
  );

  myRatingOf(type: MediaType, externalId?: string | null): number | null {
    return externalId ? (this.ratings().get(this.key(type, externalId)) ?? null) : null;
  }

  load() {
    this.http.get<Completion[]>(this.baseUrl).subscribe({
      next: (data) => {
        this.completions.set(data);
        this.loaded.set(true);
      },
      error: (err) => {
        this.loaded.set(true); // stop the spinner; the toast explains what went wrong
        this.fail(err, 'Could not load your library.');
      },
    });
    this.loadWatches();
  }

  loadWatches() {
    this.http.get<Watch[]>(`${environment.apiUrl}/api/watches`).subscribe({
      next: (data) => this.watches.set(data),
      error: (err) => this.fail(err, 'Could not load your watch history.'),
    });
  }

  add(data: Omit<Completion, 'id'>) {
    this.http.post<Completion>(this.baseUrl, data).subscribe({
      next: (created) => {
        this.forgetPending(data.mediaType, data.externalId);
        this.completions.update((list) => [created, ...list]);
        if (created.status === 'done') this.loadWatches();
      },
      error: (err) => {
        this.forgetPending(data.mediaType, data.externalId);
        if (err.status === 409) {
          this.toast.show('That one is already in your library.');
          this.load(); // refresh so the list matches the server
        } else {
          this.fail(err, 'Could not add that. Please try again.');
        }
      },
    });
  }

  // Like addFromResult, but hands back the new entry, for doing more with it straight away
  create(item: SearchResult, status: Exclude<Status, 'done'>) {
    return this.http
      .post<Completion>(this.baseUrl, {
        mediaType: item.mediaType,
        status,
        title: item.title,
        year: item.year ?? undefined,
        creator: item.creator ?? undefined,
        externalId: item.externalId,
        posterUrl: item.posterUrl ?? undefined,
      })
      .pipe(tap((created) => this.completions.update((list) => [created, ...list])));
  }

  update(id: string, changes: EntryChanges, successMessage?: string) {
    this.http.patch<Completion>(`${this.baseUrl}/${id}`, changes).subscribe({
      next: (updated) => {
        this.replaceEntry(updated);
        if (updated.status === 'done') this.loadWatches();
        if (successMessage) this.toast.show(successMessage);
      },
      error: (err) => this.fail(err, 'Could not save your changes. Please try again.'),
    });
  }

  // Gave up on it
  drop(id: string) {
    const entry = this.completions().find((c) => c.id === id);
    this.update(
      id,
      { status: 'dropped', today: new Date().toLocaleDateString('en-CA') },
      entry ? `Moved "${entry.title}" to Dropped.` : undefined
    );
  }

  // Back to Currently watching (or Want to watch, for a movie)
  pickUp(id: string) {
    const entry = this.completions().find((c) => c.id === id);
    if (!entry) return;
    this.update(id, { status: resumeStatus(entry.mediaType) }, `Picked "${entry.title}" back up.`);
  }

  remove(id: string) {
    const existing = this.completions().find((c) => c.id === id);
    this.http.delete(`${this.baseUrl}/${id}`).subscribe({
      next: () => {
        if (existing) this.forgetPending(existing.mediaType, existing.externalId);
        this.completions.update((list) => list.filter((c) => c.id !== id));
        this.loadWatches();
      },
      error: (err) => this.fail(err, 'Could not delete that. Please try again.'),
    });
  }

  logWatch(entryId: string, input: WatchInput) {
    this.http
      .post<{ entry: Completion }>(`${this.baseUrl}/${entryId}/watches`, input)
      .subscribe({
        next: ({ entry }) => {
          this.replaceEntry(entry);
          this.loadWatches();
          this.toast.show('Saved.');
        },
        error: (err) => this.fail(err, 'Could not log that. Please try again.'),
      });
  }

  updateWatch(watchId: string, input: WatchInput) {
    this.http
      .patch<{ entry: Completion | null }>(`${environment.apiUrl}/api/watches/${watchId}`, input)
      .subscribe({
        next: ({ entry }) => {
          this.replaceEntry(entry);
          this.loadWatches();
          this.toast.show('Saved.');
        },
        error: (err) => this.fail(err, 'Could not save that. Please try again.'),
      });
  }

  deleteWatch(watchId: string) {
    this.http
      .delete<{ entry: Completion | null }>(`${environment.apiUrl}/api/watches/${watchId}`)
      .subscribe({
        next: ({ entry }) => {
          this.replaceEntry(entry);
          this.loadWatches();
        },
        error: (err) => this.fail(err, 'Could not delete that watch.'),
      });
  }

  clear() {
    this.loaded.set(false);
    this.completions.set([]);
    this.watches.set([]);
    this.pending.set(new Map());
  }

  statusOf(type: MediaType, externalId: string): Status | null {
    const k = this.key(type, externalId);
    return this.statuses().get(k) ?? this.pending().get(k) ?? null;
  }

  entryFor(type: MediaType, externalId: string): Completion | undefined {
    return this.completions().find((c) => c.mediaType === type && c.externalId === externalId);
  }

  addFromResult(item: SearchResult, status: Exclude<Status, 'done'>) {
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

  private replaceEntry(entry: Completion | null) {
    if (!entry) return;
    this.completions.update((list) => list.map((c) => (c.id === entry.id ? entry : c)));
  }

  private key(type: MediaType, externalId?: string) {
    return `${type}:${externalId ?? ''}`;
  }

  private markPending(item: SearchResult, status: Status) {
    this.pending.update((m) => new Map(m).set(this.key(item.mediaType, item.externalId), status));
  }

  private forgetPending(type: MediaType, externalId?: string) {
    this.pending.update((m) => {
      const copy = new Map(m);
      copy.delete(this.key(type, externalId));
      return copy;
    });
  }

  private fail(err: HttpErrorResponse, fallback: string) {
    const message =
      err.status === 0
        ? 'Cannot reach the server. It may be waking up, so try again in a moment.'
        : (err.error?.error ?? fallback);
    this.toast.show(message, 'error');
  }
}