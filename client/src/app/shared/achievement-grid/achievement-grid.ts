import { Component, computed, input } from '@angular/core';
import { Achievement, AchievementSet } from '../../models/steam';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

// Steam's achievement icons in a grid: yours in color, the rest greyed out
@Component({
  selector: 'app-achievement-grid',
  templateUrl: './achievement-grid.html',
  styleUrl: './achievement-grid.css',
  host: { '[class.large]': "size() === 'lg'" },
})
export class AchievementGrid {
  readonly set = input.required<AchievementSet>();
  readonly size = input<'sm' | 'lg'>('sm');
  readonly limit = input<number | null>(null); // show this many, then "+N more"
  readonly showCount = input(true);

  protected readonly shown = computed(() => {
    const items = this.set().items;
    const limit = this.limit();
    return limit && items.length > limit ? items.slice(0, limit) : items;
  });

  protected readonly hiddenCount = computed(() => this.set().items.length - this.shown().length);

  protected readonly label = computed(
    () => `Achievements: ${this.set().achieved} of ${this.set().total} unlocked`
  );

  protected tip(a: Achievement): string {
    const parts = [a.description ? `${a.name}: ${a.description}` : a.name];
    if (a.unlockedAt) parts.push(`Unlocked ${dateFormat.format(new Date(a.unlockedAt * 1000))}`);
    else if (a.unlockedAt === 0) parts.push('Unlocked');
    else parts.push('Locked');
    if (a.percent !== null) parts.push(`${a.percent < 0.1 ? '<0.1' : a.percent}% of players have it`);
    return parts.join(' · ');
  }
}
