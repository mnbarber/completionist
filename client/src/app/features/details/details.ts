import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe, Location } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { Completion, MEDIA_TABS, MediaType, dropHint, statusLabel, watchNoun } from '../../models/completion';
import { DetailSeason, MediaDetails } from '../../models/details';
import { EpisodeLog } from '../../models/episode';
import { EpisodeApi } from '../../services/episode-api';
import { SearchResult } from '../../models/search-result';
import { CompletionApi } from '../../services/completion-api';
import { DetailsApi } from '../../services/details-api';
import { MovieForm } from '../../shared/movie-form/movie-form';
import { LogAgain } from '../../shared/log-again/log-again';
import { Reviews } from '../../shared/reviews/reviews';
import { AddToList } from '../../shared/add-to-list/add-to-list';
import { CollectionStrip } from '../../shared/collection-strip/collection-strip';
import { CollectionsApi } from '../../services/collections-api';
import { Collection } from '../../models/collection';
import { AchievementGrid } from '../../shared/achievement-grid/achievement-grid';
import { GameAchievements } from '../../models/steam';
import { SteamSync } from '../../services/steam-sync';
import { Auth } from '../../core/auth';
import { of, switchMap } from 'rxjs';

@Component({
  selector: 'app-details',
  imports: [Spinner, RouterLink, DecimalPipe, MovieForm, LogAgain, Reviews, AddToList, CollectionStrip, AchievementGrid],
  templateUrl: './details.html',
  styleUrl: './details.css',
})
export class Details {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  // So logging in from here comes back here
  protected here() {
    return this.router.url;
  }
  private api = inject(DetailsApi);
  protected readonly library = inject(CompletionApi);
  private location = inject(Location);
  private collections = inject(CollectionsApi);
  private steam = inject(SteamSync);
  private episodes = inject(EpisodeApi);

  type = input.required<string>();
  id = input.required<string>();

  protected readonly details = signal<MediaDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly logging = signal(false);
  protected readonly label = statusLabel;
  protected readonly noun = watchNoun;
  protected readonly dropHint = dropHint;
  protected readonly relogging = signal(false);

  // The movie collection or game series this belongs to, if any
  protected readonly collection = signal<Collection | null>(null);

  // A game's Steam achievements, with yours lit up if you play it there
  protected readonly achievements = signal<GameAchievements | null>(null);

  protected readonly status = computed(() => {
    const d = this.details();
    return d ? this.library.statusOf(d.mediaType, d.externalId) : null;
  });

  protected readonly entry = computed(() => {
    const d = this.details();
    return d ? this.library.entryFor(d.mediaType, d.externalId) : undefined;
  });

  // The same shape search and browse use, so the add buttons and rating form work unchanged
  protected readonly asResult = computed<SearchResult | null>(() => {
    const d = this.details();
    if (!d) return null;
    return {
      mediaType: d.mediaType,
      externalId: d.externalId,
      title: d.title,
      year: d.year,
      posterUrl: d.posterUrl,
      creator: d.mediaType === 'book' ? (d.credits[0]?.names[0] ?? null) : null,
    };
  });

  constructor() {
    effect((onCleanup) => {
      const type = this.type();
      const id = this.id();

      this.details.set(null);
      this.error.set('');
      this.logging.set(false);
      this.relogging.set(false);
      this.finishing.set(false);
      this.seasonError.set('');

      if (!MEDIA_TABS.some((t) => t.type === type)) {
        this.error.set('Unknown media type.');
        this.loading.set(false);
        return;
      }

      this.loading.set(true);
      const sub = this.api.get(type as MediaType, id).subscribe({
        next: (data) => {
          this.details.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load the details for this one.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });

    // Once the details are in, look up the rest of the collection. It's extra, so a
    // failure just means no collection section.
    effect((onCleanup) => {
      const d = this.details();
      this.collection.set(null);
      if (!d) return;

      const request =
        d.mediaType === 'movie' && d.collection
          ? this.collections.movie(d.collection.id)
          : d.mediaType === 'game'
            ? this.collections.gameSeries(d.externalId)
            : null;
      if (!request) return;

      const sub = request.subscribe({
        next: (c) => this.collection.set(c && c.parts.length > 1 ? c : null),
        error: () => this.collection.set(null),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  private loadAchievements = effect((onCleanup) => {
    const d = this.details();
    this.steam.version(); // reload after a sync
    this.achievements.set(null);
    if (d?.mediaType !== 'game') return;

    // Extra, like the collection: a failure just means no section
    const sub = this.steam.gameAchievements(d.externalId).subscribe({
      next: (a) => this.achievements.set(a && a.total > 0 ? a : null),
      error: () => this.achievements.set(null),
    });
    onCleanup(() => sub.unsubscribe());
  });

  // ---- Seasons, for shows ----

  // Your logged episodes for this show, when it's in your library
  protected readonly logs = signal<EpisodeLog[]>([]);
  // The season being marked or cleared, so its buttons can wait
  protected readonly busySeason = signal<string | null>(null);
  protected readonly seasonError = signal('');
  // Finishing an entry that's already in the library, from the rating form
  protected readonly finishing = signal(false);

  private loadLogs = effect((onCleanup) => {
    const id = this.entry()?.mediaType === 'tv' ? this.entry()?.id : undefined;
    this.logs.set([]);
    if (!id) return;
    const sub = this.episodes.logs(id).subscribe({ next: (logs) => this.logs.set(logs), error: () => {} });
    onCleanup(() => sub.unsubscribe());
  });

  // Episodes watched in a season, or in just its range for an anime season
  protected watched(s: DetailSeason) {
    const from = s.fromEpisode ?? 1;
    const to = s.toEpisode ?? Infinity;
    return this.logs().filter((l) => l.seasonNumber === s.seasonNumber && l.episodeNumber >= from && l.episodeNumber <= to).length;
  }

  protected seasonKey(s: DetailSeason) {
    return `${s.seasonNumber}:${s.fromEpisode ?? ''}`;
  }

  private range(s: DetailSeason) {
    return s.fromEpisode ? { fromEpisode: s.fromEpisode, toEpisode: s.toEpisode } : {};
  }

  protected seasonDone(s: DetailSeason) {
    return this.watched(s) >= s.episodeCount;
  }

  // Every real season watched (specials don't count), and the show not yet marked completed
  protected readonly readyToFinish = computed(() => {
    const seasons = (this.details()?.seasons ?? []).filter((s) => s.seasonNumber > 0);
    const s = this.status();
    return seasons.length > 0 && (s === 'current' || s === 'want') && seasons.every((x) => this.seasonDone(x));
  });

  // Marks the aired episodes of a season watched. A show not in your library yet goes in as
  // Currently watching first, and one on Want to watch moves to Currently watching.
  protected markSeason(season: DetailSeason) {
    if (this.auth.needLogin()) return;
    const item = this.asResult();
    if (!item) return;
    this.busySeason.set(this.seasonKey(season));
    this.seasonError.set('');

    const existing = this.entry();
    const entry$ = existing ? of(existing) : this.library.create(item, 'current');
    entry$
      .pipe(switchMap((e) => this.episodes.bulk(e.id, { scope: 'season', seasonNumber: season.seasonNumber, ...this.range(season), watched: true })))
      .subscribe({
        next: (logs) => {
          this.logs.set(logs);
          this.busySeason.set(null);
          const e = this.entry();
          if (e?.status === 'want') this.library.update(e.id, { status: 'current' });
        },
        error: () => {
          this.seasonError.set(`Could not mark ${season.name} watched. Please try again.`);
          this.busySeason.set(null);
        },
      });
  }

  protected clearSeason(season: DetailSeason) {
    const e = this.entry();
    if (!e || !window.confirm(`Clear ${season.name}? Your episode ratings for it will be removed too.`)) return;
    this.busySeason.set(this.seasonKey(season));
    this.seasonError.set('');
    this.episodes.bulk(e.id, { scope: 'season', seasonNumber: season.seasonNumber, ...this.range(season), watched: false }).subscribe({
      next: (logs) => {
        this.logs.set(logs);
        this.busySeason.set(null);
      },
      error: () => {
        this.seasonError.set(`Could not clear ${season.name}. Please try again.`);
        this.busySeason.set(null);
      },
    });
  }

  protected scrollTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected finishEntry(data: Omit<Completion, 'id'>) {
    const e = this.entry();
    if (e) {
      this.library.update(e.id, {
        status: 'done',
        rating: data.rating,
        finishedOn: data.finishedOn,
        rewatch: data.rewatch,
        review: data.review,
        spoiler: data.spoiler,
      });
    }
    this.finishing.set(false);
  }

  protected back() {
    this.location.back();
  }

  protected addTo(status: 'want' | 'current') {
    if (this.auth.needLogin()) return;
    const item = this.asResult();
    if (item) this.library.addFromResult(item, status);
  }

  protected addCompleted(data: Omit<Completion, 'id'>) {
    const item = this.asResult();
    if (item) this.library.addCompleted(item, data);
    this.logging.set(false);
  }
}