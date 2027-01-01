import { Spinner } from '../../shared/spinner/spinner';
import { monthOf } from '../../models/dates';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompletionApi } from '../../services/completion-api';
import { StatsApi } from '../../services/stats-api';
import { MEDIA_TABS, detailLink, finishedYear } from '../../models/completion';
import { Bar, BarChart } from '../../shared/bar-chart/bar-chart';
import { GoalsPanel } from '../../shared/goals-panel/goals-panel';
import { ratingColor, Completion } from '../../models/completion';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-stats',
  imports: [Spinner, RouterLink, BarChart, GoalsPanel],
  templateUrl: './stats.html',
  styleUrl: './stats.css',
})
export class Stats {
  private library = inject(CompletionApi);
  private statsApi = inject(StatsApi);

  protected readonly detailLink = detailLink;
  protected readonly thisYear = new Date().getFullYear();
  protected readonly loaded = this.library.loaded;
  protected readonly year = signal<number | 'all'>(this.thisYear);

  // null until the server answers
  private readonly episodeYears = signal<{ year: number; count: number }[] | null>(null);

  private readonly done = computed(() =>
    this.library.completions().filter((c) => c.status === 'done')
  );

  private readonly allWatches = computed(() => this.library.watches());

  private readonly entriesById = computed(
    () => new Map(this.library.completions().map((c) => [c.id, c] as const))
  );

  // Years that have at least one dated watch, plus the current year
  protected readonly years = computed(() => {
    const found = new Set<number>([this.thisYear]);
    for (const w of this.allWatches()) {
      const y = finishedYear(w);
      if (y) found.add(y);
    }
    return [...found].sort((a, b) => b - a);
  });

  // Everything the page shows is built from this one list
  private readonly inScope = computed(() => {
    const y = this.year();
    return y === 'all' ? this.allWatches() : this.allWatches().filter((w) => finishedYear(w) === y);
  });

  protected readonly total = computed(() => this.inScope().length);

  protected readonly average = computed(() => {
    const rated = this.inScope().filter((c) => c.rating);
    if (rated.length === 0) return null;
    const sum = rated.reduce((s, c) => s + (c.rating ?? 0), 0);
    return (sum / rated.length).toFixed(1);
  });

  protected readonly rewatches = computed(() => this.inScope().filter((c) => c.rewatch).length);

  protected readonly episodes = computed(() => {
    const rows = this.episodeYears();
    if (!rows) return null;
    const y = this.year();
    return y === 'all'
      ? rows.reduce((s, r) => s + r.count, 0)
      : (rows.find((r) => r.year === y)?.count ?? 0);
  });

  protected readonly undated = computed(() => this.allWatches().filter((w) => !w.finishedOn).length);

  protected readonly favorites = computed(() => {
    const byId = this.entriesById();
    const seen = new Set<string>();
    return this.inScope()
      .filter((w) => w.rating === 5)
      .sort((a, b) => (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''))
      .map((w) => byId.get(w.completionId))
      .filter((c): c is Completion => !!c && !!c.posterUrl)
      .filter((c) => {
        if (seen.has(c.id)) return false; // keep each title once
        seen.add(c.id);
        return true;
      })
      .slice(0, 12);
  });

  protected readonly timeline = computed<Bar[]>(() => {
    const items = this.inScope();

    if (this.year() === 'all') {
      const counts = new Map<number, number>();
      for (const c of items) {
        const y = finishedYear(c);
        if (y) counts.set(y, (counts.get(y) ?? 0) + 1);
      }
      if (counts.size === 0) return [];

      // Fill in years with nothing so the gaps show up
      const first = Math.min(...counts.keys());
      const last = Math.max(...counts.keys());
      const bars: Bar[] = [];
      for (let y = first; y <= last; y++) bars.push({ label: String(y), value: counts.get(y) ?? 0 });
      return bars;
    }

    const months = new Array<number>(12).fill(0);
    // Dates with only a year count toward the year, but can't go in a month
    for (const c of items) {
      const m = monthOf(c.finishedOn);
      if (m) months[m - 1]++;
    }
    return MONTHS.map((label, i) => ({ label, value: months[i] }));
  });

  protected readonly byType = computed<Bar[]>(() =>
    MEDIA_TABS.map((t) => ({
      label: t.label,
      value: this.inScope().filter((c) => c.mediaType === t.type).length,
    }))
  );

  protected readonly ratingBars = computed<Bar[]>(() =>
    [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((r) => ({
      label: String(r),
      value: this.inScope().filter((c) => c.rating === r).length,
      color: ratingColor(r),
    }))
  );

    // The chosen year as a number, or null while "All time" is selected
  protected readonly selectedYear = computed(() => {
    const y = this.year();
    return y === 'all' ? null : y;
  });

  constructor() {
    this.statsApi.episodesPerYear().subscribe({
      next: (rows) => this.episodeYears.set(rows),
      error: () => this.episodeYears.set(null),
    });
  }
}