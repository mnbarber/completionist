import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
import { EpisodeApi } from '../../services/episode-api';
import { Episode, EpisodeLog, SeasonData, ShowInfo } from '../../models/episode';
import { EpisodeGrid } from '../../shared/episode-grid/episode-grid';
import { StarRating } from '../../shared/star-rating/star-rating';
import { CompletionApi } from '../../services/completion-api';
import { detailLink } from '../../models/completion';

@Component({
  selector: 'app-show-detail',
  imports: [Spinner, DatePipe, DecimalPipe, RouterLink, StarRating, EpisodeGrid],
  templateUrl: './show-detail.html',
  styleUrl: './show-detail.css',
})
export class ShowDetail {
  private api = inject(EpisodeApi);
  private library = inject(CompletionApi);
  private seasonSub?: Subscription;

  completionId = input.required<string>();
  // ?season=2, from a show's page: open on that season
  startSeason = input<string>(undefined, { alias: 'season' });

  // Back goes to the show's own page; until the library loads (or for an old
  // entry with no TMDB id) it falls back to the Shows list
  protected readonly backLink = computed(() => {
    const entry = this.library.completions().find((c) => c.id === this.completionId());
    return entry?.externalId ? detailLink('tv', entry.externalId) : ['/stuff/shows'];
  });

  protected readonly backLabel = computed(() => {
    const entry = this.library.completions().find((c) => c.id === this.completionId());
    return entry?.externalId ? `Back to ${entry.title}` : 'Back to shows';
  });

  protected readonly show = signal<ShowInfo | null>(null);
  protected readonly logs = signal<EpisodeLog[]>([]);
  protected readonly season = signal<SeasonData | null>(null);
  protected readonly seasonNumber = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly seasonLoading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  // A lookup table so each episode row can find its log instantly
  private readonly logMap = computed(
    () => new Map(this.logs().map((l) => [`${l.seasonNumber}:${l.episodeNumber}`, l]))
  );

  protected readonly watchedBySeason = computed(() => {
    const counts = new Map<number, number>();
    for (const l of this.logs()) {
      counts.set(l.seasonNumber, (counts.get(l.seasonNumber) ?? 0) + 1);
    }
    return counts;
  });

  protected readonly seasonAverage = computed(() => {
    const n = this.seasonNumber();
    const rated = this.logs().filter((l) => l.seasonNumber === n && l.rating);
    if (rated.length === 0) return null;
    return rated.reduce((sum, l) => sum + (l.rating ?? 0), 0) / rated.length;
  });

  protected readonly gridCells = computed(() =>
    this.logs().map((l) => ({ s: l.seasonNumber, e: l.episodeNumber, r: l.rating ?? null }))
  );

  constructor() {
    effect((onCleanup) => {
      const id = this.completionId();
      this.loading.set(true);
      this.error.set('');
      this.show.set(null);
      this.season.set(null);

      const sub = forkJoin({ show: this.api.show(id), logs: this.api.logs(id) }).subscribe({
        next: ({ show, logs }) => {
          this.show.set(show);
          this.logs.set(logs);
          const asked = show.seasons.find((s) => String(s.seasonNumber) === untracked(this.startSeason));
          const first = asked ?? show.seasons.find((s) => s.seasonNumber > 0) ?? show.seasons[0];
          if (first) this.selectSeason(first.seasonNumber);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load this show.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  protected logFor(ep: Episode): EpisodeLog | undefined {
    return this.logMap().get(`${this.seasonNumber()}:${ep.episodeNumber}`);
  }

  protected selectSeason(n: number) {
    this.seasonNumber.set(n);
    this.season.set(null);
    this.error.set('');
    this.seasonLoading.set(true);

    this.seasonSub?.unsubscribe();
    this.seasonSub = this.api.season(this.completionId(), n).subscribe({
      next: (data) => {
        this.season.set(data);
        this.seasonLoading.set(false);
      },
      error: () => {
        this.error.set('Could not load that season.');
        this.seasonLoading.set(false);
      },
    });
  }

  protected toggleWatched(ep: Episode) {
    const season = this.seasonNumber();
    if (season === null) return;
    const id = this.completionId();

    if (this.logFor(ep)) {
      this.api.unmark(id, season, ep.episodeNumber).subscribe({
        next: () => this.removeLog(season, ep.episodeNumber),
        error: () => this.error.set('Could not update that episode.'),
      });
    } else {
      this.api.mark(id, season, ep.episodeNumber).subscribe({
        next: (log) => this.upsertLog(log),
        error: () => this.error.set('Could not update that episode.'),
      });
    }
  }

  protected rate(ep: Episode, rating: number | null) {
    const season = this.seasonNumber();
    if (season === null) return;

    this.api.mark(this.completionId(), season, ep.episodeNumber, rating).subscribe({
      next: (log) => this.upsertLog(log),
      error: () => this.error.set('Could not save that rating.'),
    });
  }

  protected bulk(scope: 'season' | 'show', watched: boolean) {
    if (!watched) {
      const message =
        scope === 'season'
          ? 'Clear this season? Your episode ratings for it will be removed too.'
          : 'Clear every episode for this show? All your episode ratings will be removed too.';
      if (!window.confirm(message)) return;
    }

    this.busy.set(true);
    this.error.set('');
    const seasonNumber = scope === 'season' ? (this.seasonNumber() ?? undefined) : undefined;

    this.api.bulk(this.completionId(), { scope, seasonNumber, watched }).subscribe({
      next: (logs) => {
        this.logs.set(logs);
        this.busy.set(false);
      },
      error: () => {
        this.error.set('Could not update episodes.');
        this.busy.set(false);
      },
    });
  }

  private upsertLog(log: EpisodeLog) {
    this.logs.update((list) => [
      ...list.filter(
        (l) => !(l.seasonNumber === log.seasonNumber && l.episodeNumber === log.episodeNumber)
      ),
      log,
    ]);
  }

  private removeLog(season: number, episode: number) {
    this.logs.update((list) =>
      list.filter((l) => !(l.seasonNumber === season && l.episodeNumber === episode))
    );
  }
}