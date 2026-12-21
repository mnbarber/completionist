import { Spinner } from '../spinner/spinner';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe, Location } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { Completion, MEDIA_TABS, MediaType, dropHint, statusLabel, watchNoun } from '../models/completion';
import { MediaDetails } from '../models/details';
import { SearchResult } from '../models/search-result';
import { CompletionApi } from '../completion-api';
import { DetailsApi } from '../details-api';
import { MovieForm } from '../movie-form/movie-form';
import { LogAgain } from '../log-again/log-again';
import { Reviews } from '../reviews/reviews';
import { AddToList } from '../add-to-list/add-to-list';
import { CollectionStrip } from '../collection-strip/collection-strip';
import { CollectionsApi } from '../collections-api';
import { Collection } from '../models/collection';
import { AchievementGrid } from '../achievement-grid/achievement-grid';
import { GameAchievements } from '../models/steam';
import { SteamSync } from '../steam-sync';
import { Auth } from '../auth';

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