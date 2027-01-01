import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe, Location } from '@angular/common';
import { BadgesApi } from '../../services/badges-api';
import { PeopleApi } from '../../services/people-api';
import { Badge } from '../../models/badge';
import { Spinner } from '../../shared/spinner/spinner';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { Progress } from '../../models/collection';
import { PixelBadge } from './pixel-badge';

// /u/megameganx/badges: every badge, earned ones in color, the rest with how close you are
@Component({
  selector: 'app-badges-page',
  imports: [DatePipe, Spinner, ProgressBar, PixelBadge],
  templateUrl: './badges-page.html',
  styleUrl: './badges-page.css',
})
export class BadgesPage {
  private api = inject(BadgesApi);
  private people = inject(PeopleApi);
  private location = inject(Location);

  readonly username = input.required<string>();

  protected readonly badges = signal<Badge[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly isMe = computed(() => this.people.username() === this.username().toLowerCase());
  protected readonly earned = computed(() => this.badges().filter((b) => b.tier > 0));
  protected readonly locked = computed(() => this.badges().filter((b) => b.tier === 0));

  constructor() {
    effect((onCleanup) => {
      this.loading.set(true);
      this.error.set('');
      const sub = this.api.forUser(this.username()).subscribe({
        next: (r) => {
          this.badges.set(r.badges);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(err.error?.error ?? 'Could not load badges right now.');
          this.loading.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected back() {
    this.location.back();
  }

  protected progress(b: Badge): Progress | null {
    if (!b.next) return null;
    const { value, target } = b.next;
    return { done: value, total: target, percent: Math.floor((value / target) * 100), complete: value >= target };
  }
}
