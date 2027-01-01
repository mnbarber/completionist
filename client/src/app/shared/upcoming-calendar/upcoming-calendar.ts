import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReleasesApi } from '../../services/releases-api';
import { MediaType, detailLink } from '../../models/completion';
import {
  UpcomingRelease,
  WEEKDAYS,
  buildCalendarMonth,
  countdownLabel,
  fullReleaseDate,
  monthLabel,
  nextReleaseMonth,
  reasonLabel,
} from '../../models/releases';
import { Spinner } from '../spinner/spinner';
import { TypeBadge } from '../type-badge/type-badge';
import { ModalDialog } from '../modal-dialog/modal-dialog';

const FILTERS: { value: MediaType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'tv', label: 'Shows' },
  { value: 'movie', label: 'Movies' },
  { value: 'book', label: 'Books' },
  { value: 'game', label: 'Games' },
];

@Component({
  selector: 'app-upcoming-calendar',
  imports: [RouterLink, Spinner, TypeBadge, ModalDialog],
  templateUrl: './upcoming-calendar.html',
  styleUrl: './upcoming-calendar.css',
})
export class UpcomingCalendar implements OnInit {
  private api = inject(ReleasesApi);

  private readonly now = new Date();
  protected readonly year = signal(this.now.getFullYear());
  protected readonly month = signal(this.now.getMonth());
  protected readonly filter = signal<MediaType | 'all'>('all');
  protected readonly items = signal<UpcomingRelease[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly selected = signal<UpcomingRelease | null>(null);

  protected readonly filters = FILTERS;
  protected readonly weekdays = WEEKDAYS;
  protected readonly detailLink = detailLink;
  protected readonly fullReleaseDate = fullReleaseDate;
  protected readonly countdownLabel = countdownLabel;
  protected readonly reasonLabel = reasonLabel;

  protected readonly filtered = computed(() => {
    const f = this.filter();
    return f === 'all' ? this.items() : this.items().filter((i) => i.mediaType === f);
  });

  protected readonly title = computed(() => monthLabel(this.year(), this.month()));

  protected readonly days = computed(() =>
    buildCalendarMonth(this.year(), this.month(), this.filtered())
  );

  protected readonly monthCount = computed(() =>
    this.days()
      .filter((d) => d.inMonth)
      .reduce((sum, d) => sum + d.items.length, 0)
  );

  protected readonly jumpTarget = computed(() => {
    if (this.monthCount() > 0) return null;
    const next = nextReleaseMonth(this.filtered());
    if (!next || (next.year === this.year() && next.month === this.month())) return null;
    return next;
  });

  protected readonly tba = computed(() =>
    this.filtered().filter((i) => !i.releaseOn || i.releaseOn.length < 10)
  );

  ngOnInit() {
    this.api.upcoming().subscribe({
      next: ({ items }) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load upcoming releases.');
        this.loading.set(false);
      },
    });
  }

  protected shiftMonth(delta: number) {
    const d = new Date(Date.UTC(this.year(), this.month() + delta, 1));
    this.year.set(d.getUTCFullYear());
    this.month.set(d.getUTCMonth());
  }

  protected goToday() {
    const today = new Date();
    this.year.set(today.getFullYear());
    this.month.set(today.getMonth());
  }

  protected jumpTo(year: number, month: number) {
    this.year.set(year);
    this.month.set(month);
  }
}
