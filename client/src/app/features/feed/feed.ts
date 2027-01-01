import { Spinner } from '../../shared/spinner/spinner';
import { TypeBadge } from '../../shared/type-badge/type-badge';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { ReviewCard } from '../../shared/review-card/review-card';
import { UpNext } from '../../shared/up-next/up-next';
import { UpcomingCalendar } from '../../shared/upcoming-calendar/upcoming-calendar';
import { ReviewsApi } from '../../services/reviews-api';
import { Review } from '../../models/review';
import { Toast } from '../../core/toast';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { Auth } from '../../core/auth';
import { SITE } from '../../site-config';
import { RecapApi } from '../../services/recap-api';
import { isRecapSeason, recapYear } from '../../models/recap';
import { FeedItem } from '../../models/feed-item';
import { PopularItem } from '../../models/popular-item';
import { detailLink, ratingColor, rewatchTag } from '../../models/completion';

@Component({
  selector: 'app-feed',
  imports: [Spinner, TypeBadge, RouterLink, ModalDialog, ReviewCard, UpNext, UpcomingCalendar],
  templateUrl: './feed.html',
  styleUrl: './feed.css',
})
export class Feed implements OnInit {
  private api = inject(PeopleApi);
  private reviewsApi = inject(ReviewsApi);
  private toast = inject(Toast);
  private auth = inject(Auth);

  // Signed out: a welcome and the popular row, with no friends row
  protected readonly guest = computed(() => !this.auth.user());
  protected readonly site = SITE;

  // December and January: a banner for your yearly recap, once there's enough for one
  private recapApi = inject(RecapApi);
  protected readonly recapYear = recapYear();
  protected readonly recapReady = signal(false);
  protected readonly username = computed(() => this.api.username());

  // The friend's entry whose review is open in the popup
  protected readonly reading = signal<FeedItem | null>(null);
  protected readonly readingReviews = signal<Review[]>([]);
  protected readonly readingLoading = signal(false);
  protected readonly readingError = signal('');

  items = signal<FeedItem[]>([]);
  loading = signal(true);
  error = signal('');

  protected readonly popular = signal<PopularItem[]>([]);
  protected readonly popularLoading = signal(true);
  protected readonly popularError = signal('');

  // Each row shows only as many posters as fit on one line, until opened up
  protected readonly friendsOpen = signal(false);
  protected readonly popularOpen = signal(false);

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;
  protected readonly rewatchTag = rewatchTag;

  // Display name if they set one, otherwise their username
  protected readonly name = computed(() => this.api.displayName() || this.api.username() || '');

  ngOnInit() {
    const me = this.api.username();
    if (me && isRecapSeason()) {
      this.recapApi.years(me).subscribe({
        next: (years) => this.recapReady.set(years.includes(this.recapYear)),
        error: () => {},
      });
    }

    if (this.guest()) {
      this.loading.set(false);
    } else this.api.feed().subscribe({
      next: (data) => {
        this.items.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your feed.');
        this.loading.set(false);
      },
    });

    this.api.popular().subscribe({
      next: (data) => {
        this.popular.set(data);
        this.popularLoading.set(false);
      },
      error: () => {
        this.popularError.set('Could not load what is popular.');
        this.popularLoading.set(false);
      },
    });
  }

  // 3.5 becomes "★★★½"
  protected stars(rating: number): string {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }

  protected openReview(item: FeedItem) {
    this.reading.set(item);
    this.readingReviews.set([]);
    this.readingError.set('');
    this.readingLoading.set(true);
    this.reviewsApi.forEntry(item.id).subscribe({
      next: (reviews) => {
        this.readingReviews.set(reviews);
        this.readingLoading.set(false);
      },
      error: () => {
        this.readingError.set('Could not load that review.');
        this.readingLoading.set(false);
      },
    });
  }

  protected closeReview() {
    this.reading.set(null);
  }

  protected toggleLike(review: Review) {
    const request = review.likedByMe
      ? this.reviewsApi.unlike(review.id)
      : this.reviewsApi.like(review.id);
    request.subscribe({
      next: (state) =>
        this.readingReviews.update((list) =>
          list.map((r) => (r.id === review.id ? { ...r, ...state } : r))
        ),
      error: (err) => this.toast.show(err.error?.error ?? 'Could not update that like.', 'error'),
    });
  }
}
