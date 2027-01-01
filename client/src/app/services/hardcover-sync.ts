import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { CompletionApi } from './completion-api';
import { Toast } from '../core/toast';
import { HardcoverBatch, HardcoverResult, HardcoverStatus } from '../models/hardcover';

const AUTO_SYNC_EVERY = 30 * 60 * 1000;
const MAX_BATCHES = 200;

// Your reading comes in from Hardcover, which Grimmory (and other reading apps) send it to
@Injectable({ providedIn: 'root' })
export class HardcoverSync {
  private http = inject(HttpClient);
  private library = inject(CompletionApi);
  private toast = inject(Toast);
  private base = `${environment.apiUrl}/api/hardcover`;

  readonly status = signal<HardcoverStatus | null>(null);
  readonly running = signal(false);
  readonly readSoFar = signal(0);
  readonly lastResult = signal<HardcoverResult | null>(null);

  async refresh() {
    try {
      this.status.set(await firstValueFrom(this.http.get<HardcoverStatus>(this.base)));
    } catch {
      this.status.set(null);
    }
  }

  // Called after login: sync quietly if it has been a while, and only mention it if something came in
  async init() {
    await this.refresh();
    const s = this.status();
    if (!s?.connected || !s.autoSync) return;

    const last = s.lastSyncAt ? new Date(s.lastSyncAt).getTime() : 0;
    if (Date.now() - last < AUTO_SYNC_EVERY) return;

    const r = await this.run({ quiet: true });
    const count = (r?.added ?? 0) + (r?.moved ?? 0) + (r?.reads ?? 0);
    if (count > 0) this.toast.show(`Synced your reading from Hardcover (${summary(r!)}).`);
  }

  reset() {
    this.status.set(null);
    this.lastResult.set(null);
  }

  async connect(token: string) {
    await firstValueFrom(this.http.put(`${this.base}/token`, { token }));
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

  // Reads your shelves in pages until there's nothing new left
  async run({ quiet = false } = {}): Promise<HardcoverResult | null> {
    if (this.running()) return null;
    this.running.set(true);
    this.readSoFar.set(0);

    const total: HardcoverResult = { added: 0, moved: 0, reads: 0, unchanged: 0, failed: 0, unmatched: [] };
    let offset = 0;

    try {
      for (let i = 0; i < MAX_BATCHES; i++) {
        const batch = await firstValueFrom(this.http.post<HardcoverBatch>(`${this.base}/sync`, { offset }));
        offset = batch.nextOffset;
        total.added += batch.added;
        total.moved += batch.moved;
        total.reads += batch.reads;
        total.unchanged += batch.unchanged;
        total.failed += batch.failed;
        total.unmatched.push(...batch.unmatched);
        this.readSoFar.set(offset);
        if (batch.done) break;
      }

      this.lastResult.set(total);
      if (total.added || total.moved || total.reads) this.library.load();
      await this.refresh();
      return total;
    } catch (err) {
      const e = err as { error?: { error?: string; reconnect?: boolean } };
      // An expired key matters even on a quiet sync, since nothing will come in until it's replaced
      if (!quiet || e.error?.reconnect) {
        this.toast.show(e.error?.error ?? 'Hardcover sync failed. Please try again.', 'error');
      }
      if (e.error?.reconnect) await this.refresh();
      return null;
    } finally {
      this.running.set(false);
    }
  }
}

// "2 new books, 3 reads logged"
export function summary(r: HardcoverResult): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const parts = [
    r.added ? n(r.added, 'new book', 'new books') : '',
    r.moved ? n(r.moved, 'book moved along', 'books moved along') : '',
    r.reads ? n(r.reads, 'read logged', 'reads logged') : '',
  ].filter(Boolean);
  return parts.join(', ') || 'nothing new';
}
