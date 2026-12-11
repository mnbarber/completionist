import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { CompletionApi } from './completion-api';
import { PlexServer, PlexStatus, SyncBatch, SyncResult } from './models/plex';
import { Toast } from './toast';

const AUTO_SYNC_EVERY = 30 * 60 * 1000;
const MAX_BATCHES = 400;

@Injectable({ providedIn: 'root' })
export class PlexSync {
  private http = inject(HttpClient);
  private library = inject(CompletionApi);
  private toast = inject(Toast);
  private base = `${environment.apiUrl}/api/plex`;

  readonly status = signal<PlexStatus | null>(null);
  readonly running = signal(false);
  readonly readSoFar = signal(0);
  readonly lastResult = signal<SyncResult | null>(null);

  async refresh() {
    try {
      this.status.set(await firstValueFrom(this.http.get<PlexStatus>(this.base)));
    } catch {
      this.status.set(null);
    }
  }

  // Called after login: load the status, and sync quietly if it has been a while
  async init() {
    await this.refresh();
    const s = this.status();
    if (!s?.connected || !s.serverId || !s.autoSync) return;

    const last = s.lastSyncAt ? new Date(s.lastSyncAt).getTime() : 0;
    if (Date.now() - last < AUTO_SYNC_EVERY) return;

    const result = await this.run();
    const count = (result?.movies ?? 0) + (result?.episodes ?? 0);
    if (count > 0) {
      this.toast.show(`Synced ${count} ${count === 1 ? 'play' : 'plays'} from Plex.`);
    }
  }

  reset() {
    this.status.set(null);
    this.lastResult.set(null);
  }

  startSignIn() {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return firstValueFrom(this.http.post<{ url: string }>(`${this.base}/pin`, { timeZone }));
  }

  async checkSignIn() {
    const result = await firstValueFrom(
      this.http.post<{ connected: boolean }>(`${this.base}/pin/check`, {})
    );
    return result.connected;
  }

  servers() {
    return firstValueFrom(this.http.get<PlexServer[]>(`${this.base}/servers`));
  }

  async chooseServer(serverId: string) {
    await firstValueFrom(this.http.put(`${this.base}/server`, { serverId }));
    await this.refresh();
  }

  async setAutoSync(autoSync: boolean) {
    await firstValueFrom(this.http.patch(this.base, { autoSync }));
    await this.refresh();
  }

  async retryUnmatched() {
    await firstValueFrom(this.http.post(`${this.base}/retry-unmatched`, {}));
    this.lastResult.set(null);
    await this.refresh();
  }

  async disconnect() {
    await firstValueFrom(this.http.delete(this.base));
    this.lastResult.set(null);
    await this.refresh();
  }

  // Reads your plays in small batches until there are none left
  async run(startFrom?: number): Promise<SyncResult | null> {
    if (this.running()) return null;
    this.running.set(true);
    this.readSoFar.set(0);

    const total: SyncResult = {
      movies: 0,
      episodes: 0,
      newShows: 0,
      skipped: 0,
      failed: 0,
      unmatched: [],
      earlierUnmatched: 0,
    };
    let offset = 0;
    let since: number | undefined;

    try {
      for (let i = 0; i < MAX_BATCHES; i++) {
        const batch = await firstValueFrom(
          this.http.post<SyncBatch>(`${this.base}/sync`, { offset, since, startFrom })
        );

        since = batch.since;
        offset = batch.nextOffset;
        total.movies += batch.movies;
        total.episodes += batch.episodes;
        total.newShows += batch.newShows;
        total.skipped += batch.skipped;
        total.earlierUnmatched += batch.earlierUnmatched;
        total.failed += batch.failed;
        total.unmatched.push(...batch.unmatched);
        this.readSoFar.set(offset);

        if (batch.done) break;
      }

      this.lastResult.set(total);
      this.library.load();
      await this.refresh();
      return total;
    } catch (err) {
      const e = err as { error?: { error?: string; reconnect?: boolean } };
      this.toast.show(e.error?.error ?? 'Plex sync failed. Please try again.', 'error');
      if (e.error?.reconnect) await this.refresh();
      return null;
    } finally {
      this.running.set(false);
    }
  }
}