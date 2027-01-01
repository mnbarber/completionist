import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Spinner } from '../../shared/spinner/spinner';
import { ProgressBar } from '../../shared/progress-bar/progress-bar';
import { CollectionsApi } from '../../services/collections-api';
import { CompletionApi } from '../../services/completion-api';
import { Toast } from '../../core/toast';
import { Collection, CollectionPart, progressOf } from '../../models/collection';
import { detailLink, ratingColor } from '../../models/completion';
import { Auth } from '../../core/auth';

// /collections/movie/1241: one movie collection, every film in it, and how far you are
@Component({
  selector: 'app-collection-page',
  imports: [RouterLink, Spinner, ProgressBar],
  templateUrl: './collection-page.html',
  styleUrl: './collection-page.css',
})
export class CollectionPage {
  protected readonly auth = inject(Auth);
  private api = inject(CollectionsApi);
  private library = inject(CompletionApi);
  private toast = inject(Toast);
  private location = inject(Location);

  readonly id = input.required<string>();

  protected readonly collection = signal<Collection | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;

  protected readonly progress = computed(() =>
    progressOf(this.collection()?.parts ?? [], (t, id) => this.library.statusOf(t, id))
  );

  // Released films that aren't anywhere in your library yet
  protected readonly untracked = computed(() =>
    (this.collection()?.parts ?? []).filter((p) => p.released && !this.statusOf(p))
  );

  constructor() {
    effect((onCleanup) => {
      this.loading.set(true);
      this.error.set('');
      const sub = this.api.movie(this.id()).subscribe({
        next: (c) => {
          this.collection.set(c);
          this.loading.set(false);
        },
        error: (err) => {
          this.collection.set(null);
          this.error.set(err.error?.error ?? 'Could not load that collection right now.');
          this.loading.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected back() {
    this.location.back();
  }

  protected statusOf(p: CollectionPart) {
    return this.library.statusOf(p.mediaType, p.externalId);
  }

  protected myRating(p: CollectionPart) {
    return this.library.myRatingOf(p.mediaType, p.externalId);
  }

  protected stars(rating: number): string {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }

  protected addToWant(p: CollectionPart) {
    if (this.auth.needLogin()) return;
    this.library.addFromResult({ ...p, creator: null }, 'want');
  }

  // One click to put the rest of the collection on your watchlist
  protected addRest() {
    if (this.auth.needLogin()) return;
    const rest = this.untracked();
    for (const p of rest) this.addToWant(p);
    this.toast.show(`Added ${rest.length} ${rest.length === 1 ? 'movie' : 'movies'} to Want to watch.`);
  }
}
