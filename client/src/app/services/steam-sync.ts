import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { CompletionApi } from './completion-api';
import { Toast } from '../core/toast';
import { AchievementMap, GameAchievements, SteamBatch, SteamPrompt, SteamResult, SteamStatus } from '../models/steam';

const AUTO_SYNC_EVERY = 30 * 60 * 1000;
const MAX_BATCHES = 300;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Your Steam games: what you're playing, what you've 100%'d, and "Finished it?" for the rest
@Injectable({ providedIn: 'root' })
export class SteamSync {
  private http = inject(HttpClient);
  private library = inject(CompletionApi);
  private toast = inject(Toast);
  private base = `${environment.apiUrl}/api/steam`;

  readonly status = signal<SteamStatus | null>(null);
  readonly running = signal(false);
  readonly checked = signal(0);
  readonly totalGames = signal(0);
  readonly lastResult = signal<SteamResult | null>(null);

  // The "Finished it?" deck
  readonly queue = signal<SteamPrompt[]>([]);
  readonly queueCount = signal(0);
  readonly modalOpen = signal(false);

  // Bumped whenever achievements may have changed, so pages showing them reload
  readonly version = signal(0);

  async refresh() {
    try {
      this.status.set(await firstValueFrom(this.http.get<SteamStatus>(this.base)));
    } catch {
      this.status.set(null);
    }
  }

  // Called after login: sync quietly if it has been a while, then mention anything that came in
  async init() {
    await this.refresh();
    const s = this.status();
    if (!s?.connected) return;

    const last = s.lastSyncAt ? new Date(s.lastSyncAt).getTime() : 0;
    if (s.autoSync && Date.now() - last >= AUTO_SYNC_EVERY) {
      const r = await this.run({ quiet: true });
      if (r && (r.added || r.moved || r.completed.length)) {
        this.toast.show(`Synced your Steam games (${summary(r)}).`);
      }
    }
    await this.loadQueue();
  }

  reset() {
    this.status.set(null);
    this.lastResult.set(null);
    this.queue.set([]);
    this.queueCount.set(0);
    this.modalOpen.set(false);
  }

  // Sign in through Steam: returns the steamcommunity.com page to go to
  async startSignIn() {
    const { url } = await firstValueFrom(
      this.http.post<{ url: string }>(`${this.base}/openid/start`, { timeZone: timeZone() })
    );
    return url;
  }

  // Steam sends you back with these in the address; the server checks them with Steam
  async finishSignIn(params: Record<string, string>) {
    await firstValueFrom(this.http.post(`${this.base}/openid/verify`, { params }));
    await this.refresh();
  }

  async connectProfile(profile: string) {
    await firstValueFrom(this.http.put(`${this.base}/profile`, { profile, timeZone: timeZone() }));
    await this.refresh();
  }

  async setAutoSync(autoSync: boolean) {
    await firstValueFrom(this.http.patch(this.base, { autoSync }));
    await this.refresh();
  }

  async retryUnmatched() {
    await firstValueFrom(this.http.post(`${this.base}/retry-unmatched`, {}));
    this.lastResult.set(null);
  }

  async disconnect() {
    await firstValueFrom(this.http.delete(this.base));
    this.lastResult.set(null);
    this.queue.set([]);
    this.queueCount.set(0);
    await this.refresh();
    this.version.update((v) => v + 1);
  }

  // Goes through your played games in pages; ones you haven't played since last time are quick
  async run({ quiet = false } = {}): Promise<SteamResult | null> {
    if (this.running()) return null;
    this.running.set(true);
    this.checked.set(0);

    const total: SteamResult = { added: 0, moved: 0, completed: [], cards: 0, updated: 0, failed: 0, unmatched: [] };
    let offset = 0;

    try {
      for (let i = 0; i < MAX_BATCHES; i++) {
        const batch = await firstValueFrom(
          this.http.post<SteamBatch>(`${this.base}/sync`, { offset, timeZone: timeZone() })
        );
        offset = batch.nextOffset;
        total.added += batch.added;
        total.moved += batch.moved;
        total.completed.push(...batch.completed);
        total.cards += batch.cards;
        total.updated += batch.updated;
        total.failed += batch.failed;
        total.unmatched.push(...batch.unmatched);
        this.checked.set(offset);
        this.totalGames.set(batch.totalGames);
        if (batch.done) break;
      }

      this.lastResult.set(total);
      if (total.added || total.moved || total.completed.length) this.library.load();
      if (total.updated) this.version.update((v) => v + 1);
      await this.refresh();
      if (total.cards) await this.loadQueue();
      return total;
    } catch (err) {
      const e = err as { error?: { error?: string; private?: boolean } };
      // A private profile matters even on a quiet sync, since nothing comes in until it's changed
      if (!quiet || e.error?.private) {
        this.toast.show(e.error?.error ?? 'Steam sync failed. Please try again.', 'error');
      }
      return null;
    } finally {
      this.running.set(false);
    }
  }

  // ---- "Finished it?" cards ----

  async loadQueue() {
    try {
      const { items, count } = await firstValueFrom(
        this.http.get<{ items: SteamPrompt[]; count: number }>(`${this.base}/queue`)
      );
      this.queue.set(items);
      this.queueCount.set(count);
    } catch {
      // the header button just stays hidden
    }
  }

  private drop(card: SteamPrompt) {
    this.queue.update((q) => q.filter((c) => c.id !== card.id));
    this.queueCount.update((n) => Math.max(0, n - 1));
  }

  async finish(card: SteamPrompt, answer: { rating: number | null; finishedOn: string | null; review: string }) {
    try {
      await firstValueFrom(
        this.http.post(`${this.base}/queue/${card.id}/finish`, {
          rating: answer.rating,
          finishedOn: answer.finishedOn,
          review: answer.review.trim() || undefined,
        })
      );
      this.drop(card);
      this.library.load();
      this.version.update((v) => v + 1);
      return true;
    } catch (err) {
      const e = err as { error?: { error?: string } };
      this.toast.show(e.error?.error ?? `Could not save "${card.title}". Please try again.`, 'error');
      return false;
    }
  }

  async later(card: SteamPrompt) {
    return this.answer(card, 'later');
  }

  async didNotFinish(card: SteamPrompt) {
    return this.answer(card, 'dnf');
  }

  private async answer(card: SteamPrompt, action: 'later' | 'dnf') {
    try {
      const r = await firstValueFrom(
        this.http.post<{ removed?: boolean; changed?: boolean }>(`${this.base}/queue/${card.id}/${action}`, {})
      );
      this.drop(card);
      if (r.removed || r.changed) this.library.load();
      return true;
    } catch {
      this.toast.show('Could not save that. Please try again.', 'error');
      return false;
    }
  }

  // ---- Achievements ----

  achievements() {
    return this.http.get<AchievementMap>(`${this.base}/achievements`);
  }

  gameAchievements(rawgId: string) {
    return this.http.get<GameAchievements | null>(
      `${this.base}/achievements/game/${encodeURIComponent(rawgId)}`
    );
  }
}

// "2 new games, 1 finished with every achievement"
export function summary(r: SteamResult): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const parts = [
    r.added ? n(r.added, 'new game', 'new games') : '',
    r.moved ? n(r.moved, 'game started', 'games started') : '',
    r.completed.length ? n(r.completed.length, 'finished with every achievement', 'finished with every achievement') : '',
  ].filter(Boolean);
  return parts.join(', ') || 'nothing new';
}
