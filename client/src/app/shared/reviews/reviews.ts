import { Router, RouterLink } from '@angular/router';
import { Spinner } from '../spinner/spinner';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { CompletionApi } from '../../services/completion-api';
import { MediaType } from '../../models/completion';
import { LikeState, Review, ReviewList, ReviewSort } from '../../models/review';
import { WatchInput, sortWatches } from '../../models/watch';
import { LogAgain } from '../log-again/log-again';
import { ReviewCard } from '../review-card/review-card';
import { ReviewsApi } from '../../services/reviews-api';
import { Toast } from '../../core/toast';
import { WatchForm } from '../watch-form/watch-form';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-reviews',
  imports: [RouterLink, Spinner, ReviewCard, WatchForm, LogAgain],
  templateUrl: './reviews.html',
  styleUrl: './reviews.css',
})
export class Reviews {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  // So logging in from here comes back here
  protected here() {
    return this.router.url;
  }
  private api = inject(ReviewsApi);
  private library = inject(CompletionApi);
  private toast = inject(Toast);

  mediaType = input.required<MediaType>();
  urlId = input.required<string>();
  externalId = input.required<string>();

  protected readonly sorts: { id: ReviewSort; label: string }[] = [
    { id: 'popular', label: 'Popular' },
    { id: 'newest', label: 'Newest' },
    { id: 'following', label: 'From people you follow' },
  ];

  protected readonly sort = signal<ReviewSort>('popular');
  protected readonly data = signal<ReviewList | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly adding = signal(false);
  protected readonly editingWatchId = signal<string | null>(null);
  protected readonly editHeading = signal('Edit your review');

  protected readonly entry = computed(() =>
    this.library.entryFor(this.mediaType(), this.externalId())
  );
  protected readonly editingWatch = computed(() =>
    this.library.watches().find((w) => w.id === this.editingWatchId())
  );

  constructor() {
    effect((onCleanup) => {
      const type = this.mediaType();
      const id = this.urlId();
      const sort = this.sort();
      this.library.watches(); // reload whenever your own logs or reviews change

      this.loading.set(true);
      this.error.set('');

      const sub = this.api.list(type, id, sort).subscribe({
        next: (data) => {
          this.data.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load reviews.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  // Review your latest log if it has none yet; otherwise start a new log
  protected writeReview() {
    const entry = this.entry();
    if (!entry) return;

    const latest = sortWatches(this.library.watches().filter((w) => w.completionId === entry.id))[0];
    if (latest && !latest.review) {
      this.editHeading.set('Write a review');
      this.editingWatchId.set(latest.id);
    } else {
      this.adding.set(true);
    }
  }

  protected editReview(watchId: string) {
    this.editHeading.set('Edit your review');
    this.editingWatchId.set(watchId);
  }

  protected saveEdit(input: WatchInput) {
    const id = this.editingWatchId();
    if (id) this.library.updateWatch(id, input);
    this.editingWatchId.set(null);
  }

  // Deleting a review keeps the log itself in your history
  protected removeReview(review: Review) {
    if (window.confirm('Delete this review? The log stays in your history.')) {
      this.library.updateWatch(review.watchId, { review: '' });
    }
  }

  protected toggleLike(review: Review) {
    if (this.auth.needLogin()) return;
    const request = review.likedByMe ? this.api.unlike(review.id) : this.api.like(review.id);
    request.subscribe({
      next: (state) => this.applyLike(review.id, state),
      error: (err) => this.toast.show(err.error?.error ?? 'Could not update that like.', 'error'),
    });
  }

  private applyLike(id: string, state: LikeState) {
    this.data.update(
      (d) => d && { ...d, reviews: d.reviews.map((r) => (r.id === id ? { ...r, ...state } : r)) }
    );
  }
}