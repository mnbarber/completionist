import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BadgesApi } from '../../services/badges-api';
import { CompletionApi } from '../../services/completion-api';
import { Badge } from '../../models/badge';

// Wait for a burst of changes (like an import) to settle before checking
const SETTLE = 2500;

// Notices newly earned badges and holds them for the unlock pop-up
@Injectable({ providedIn: 'root' })
export class BadgeWatcher {
  private api = inject(BadgesApi);
  private library = inject(CompletionApi);

  readonly unlocked = signal<Badge[]>([]);
  readonly firstTime = signal(false);
  private active = false;
  private timer?: ReturnType<typeof setTimeout>;
  private checking = false;

  constructor() {
    // Logging, rating, or reviewing something changes your library, which might earn a badge
    effect(() => {
      this.library.completions();
      this.library.watches();
      untracked(() => {
        if (this.active && this.library.loaded()) this.soon();
      });
    });
  }

  start() {
    this.active = true;
    this.soon();
  }

  stop() {
    this.active = false;
    clearTimeout(this.timer);
    this.unlocked.set([]);
  }

  private soon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), SETTLE);
  }

  async check() {
    // One at a time, and not while the pop-up is already up
    if (this.checking || this.unlocked().length) return;
    this.checking = true;
    try {
      const r = await firstValueFrom(this.api.newOnes());
      if (!this.active) return;
      this.firstTime.set(r.firstTime);
      this.unlocked.set(r.badges);
    } catch {
      // Badges are a nice extra, so a failed check stays quiet
    } finally {
      this.checking = false;
    }
  }

  async dismiss() {
    this.unlocked.set([]);
    try {
      await firstValueFrom(this.api.markSeen());
    } catch {
      // Worst case, the pop-up shows again next time
    }
  }
}
