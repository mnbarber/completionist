import { Spinner } from '../spinner/spinner';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe, Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Completion, MEDIA_TABS, MediaType, statusLabel, watchNoun } from '../models/completion';
import { MediaDetails } from '../models/details';
import { SearchResult } from '../models/search-result';
import { CompletionApi } from '../completion-api';
import { DetailsApi } from '../details-api';
import { MovieForm } from '../movie-form/movie-form';
import { LogAgain } from '../log-again/log-again';
import { Reviews } from '../reviews/reviews';
import { AddToList } from '../add-to-list/add-to-list';

@Component({
  selector: 'app-details',
  imports: [Spinner, RouterLink, DecimalPipe, MovieForm, LogAgain, Reviews, AddToList],
  templateUrl: './details.html',
  styleUrl: './details.css',
})
export class Details {
  private api = inject(DetailsApi);
  private library = inject(CompletionApi);
  private location = inject(Location);

  type = input.required<string>();
  id = input.required<string>();

  protected readonly details = signal<MediaDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly logging = signal(false);
  protected readonly label = statusLabel;
  protected readonly noun = watchNoun;
  protected readonly relogging = signal(false);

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
  }

  protected back() {
    this.location.back();
  }

  protected addTo(status: 'want' | 'current') {
    const item = this.asResult();
    if (item) this.library.addFromResult(item, status);
  }

  protected addCompleted(data: Omit<Completion, 'id'>) {
    const item = this.asResult();
    if (item) this.library.addCompleted(item, data);
    this.logging.set(false);
  }
}