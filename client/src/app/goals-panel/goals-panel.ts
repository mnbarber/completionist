import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { CompletionApi } from '../completion-api';
import { StatsApi } from '../stats-api';
import { Toast } from '../toast';
import { MEDIA_TABS, MediaType, finishedYear } from '../models/completion';
import { Goal } from '../models/goal';

@Component({
  selector: 'app-goals-panel',
  templateUrl: './goals-panel.html',
  styleUrl: './goals-panel.css',
})
export class GoalsPanel {
  private library = inject(CompletionApi);
  private api = inject(StatsApi);
  private toast = inject(Toast);

  year = input.required<number>();

  private readonly goals = signal<Goal[]>([]);
  protected readonly editing = signal<MediaType | null>(null);

  // One row per media type: how many you finished this year and the goal, if any
  protected readonly rows = computed(() => {
    const year = this.year();
    const done = this.library
      .completions()
      .filter((c) => c.status === 'done' && finishedYear(c) === year);

    return MEDIA_TABS.map((t) => {
      const goal = this.goals().find((g) => g.mediaType === t.type);
      const count = done.filter((c) => c.mediaType === t.type).length;
      return {
        type: t.type,
        label: t.label,
        count,
        target: goal?.target ?? null,
        percent: goal ? Math.min(100, Math.round((count / goal.target) * 100)) : 0,
      };
    });
  });

  constructor() {
    effect((onCleanup) => {
      const year = this.year();
      this.goals.set([]);
      this.editing.set(null);

      const sub = this.api.goals(year).subscribe({
        next: (goals) => this.goals.set(goals),
        error: () => this.toast.show('Could not load your goals.', 'error'),
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  protected paceNote(row: { count: number; target: number | null }): string | null {
    const year = this.year();
    const now = new Date();
    if (!row.target || year !== now.getFullYear()) return null;
    if (row.count >= row.target) return 'Goal reached';

    const start = new Date(year, 0, 1).getTime();
    const end = new Date(year + 1, 0, 1).getTime();
    const expected = row.target * ((now.getTime() - start) / (end - start));
    const diff = Math.round(row.count - expected);

    if (diff === 0) return 'On pace';
    return diff > 0 ? `${diff} ahead of pace` : `${-diff} behind pace`;
  }

  protected save(type: MediaType, value: number) {
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      this.toast.show('Enter a whole number from 1 to 1000.', 'error');
      return;
    }

    this.api.setGoal(this.year(), type, value).subscribe({
      next: (goal) => {
        this.goals.update((list) => [...list.filter((g) => g.mediaType !== type), goal]);
        this.editing.set(null);
      },
      error: (err) => this.toast.show(err.error?.error ?? 'Could not save that goal.', 'error'),
    });
  }

  protected clear(type: MediaType) {
    this.api.clearGoal(this.year(), type).subscribe({
      next: () => {
        this.goals.update((list) => list.filter((g) => g.mediaType !== type));
        this.editing.set(null);
      },
      error: () => this.toast.show('Could not remove that goal.', 'error'),
    });
  }
}