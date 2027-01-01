import { Component, OnDestroy, computed, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { RecapApi } from '../../services/recap-api';
import { Recap } from '../../models/recap';
import { detailLink, ratingColor } from '../../models/completion';
import { PixelBadge } from '../badges/pixel-badge';
import { Toast } from '../../core/toast';
import { CountUp } from './count-up';
import { StoryMode } from '../../core/story-mode';

type SlideKey =
  | 'intro' | 'total' | 'split' | 'hours' | 'months' | 'streak' | 'bestDay' | 'show' | 'books' | 'games' | 'achievements'
  | 'genres' | 'favorites' | 'ratings' | 'hotTake' | 'rewatched' | 'badges' | 'persona' | 'summary';

const SECONDS: Partial<Record<SlideKey, number>> = { intro: 5, persona: 8, favorites: 8, months: 8, books: 8, games: 8, achievements: 9 };
const HOLD_MS = 220; // pressing longer than this pauses instead of moving on

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' });

// Your year, told like a story: one bright slide at a time
@Component({
  selector: 'app-recap-page',
  imports: [RouterLink, DecimalPipe, NgTemplateOutlet, PixelBadge, CountUp],
  templateUrl: './recap-page.html',
  styleUrl: './recap-page.css',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class RecapPage implements OnDestroy {
  private api = inject(RecapApi);
  private router = inject(Router);
  private toast = inject(Toast);
  private story = inject(StoryMode);

  readonly username = input.required<string>();
  readonly year = input.required<string>();

  protected readonly recap = signal<Recap | null>(null);
  protected readonly error = signal('');
  protected readonly index = signal(0);
  protected readonly paused = signal(false);
  protected readonly run = signal(0); // restarts the progress animation

  protected readonly detailLink = detailLink;
  protected readonly ratingColor = ratingColor;
  protected readonly monthLetters = MONTH_LETTERS;
  protected readonly types = [
    { key: 'movie', emoji: '🎬', one: 'movie', many: 'movies' },
    { key: 'tv', emoji: '📺', one: 'show', many: 'shows' },
    { key: 'book', emoji: '📚', one: 'book', many: 'books' },
    { key: 'game', emoji: '🎮', one: 'game', many: 'games' },
  ] as const;

  private pressedAt = 0;
  private holdTimer?: ReturnType<typeof setTimeout>;

  protected readonly name = computed(() => {
    const r = this.recap();
    return r ? r.displayName || '@' + r.username : '';
  });
  protected readonly you = computed(() => (this.recap()?.isMe ? 'you' : this.name()));
  protected readonly your = computed(() => (this.recap()?.isMe ? 'your' : `${this.name()}'s`));

  protected readonly slides = computed<SlideKey[]>(() => {
    const r = this.recap();
    if (!r) return [];
    const has = (key: SlideKey, when: unknown) => (when ? [key] : []);
    return [
      'intro',
      'total',
      ...has('split', r.totals.all > 0),
      ...has('hours', this.hours() >= 2),
      ...has('months', r.topMonth),
      ...has('streak', r.streak),
      ...has('bestDay', r.bestDay),
      ...has('show', r.topShow && r.topShow.episodes >= 5),
      ...has('books', r.books),
      ...has('games', r.games),
      ...has('achievements', r.achievements && r.achievements.count >= 3),
      ...has('genres', r.genres.length >= 3),
      ...has('favorites', r.favorites.length >= 3),
      ...has('ratings', r.ratings.count >= 5),
      ...has('hotTake', r.hotTake),
      ...has('rewatched', r.mostRewatched),
      ...has('badges', r.badges.length),
      'persona',
      'summary',
    ] as SlideKey[];
  });

  protected readonly slide = computed(() => this.slides()[this.index()] ?? 'intro');
  protected readonly duration = computed(() => (SECONDS[this.slide()] ?? 6.5) * 1000);

  protected readonly hours = computed(() => {
    const m = this.recap()?.minutes;
    return m ? Math.round((m.movies + m.episodes) / 60) : 0;
  });

  protected readonly typeCounts = computed(() => {
    const r = this.recap();
    if (!r) return [];
    const max = Math.max(1, ...this.types.map((t) => r.totals[t.key]));
    return this.types
      .map((t) => ({ ...t, count: r.totals[t.key], share: r.totals[t.key] / max }))
      .filter((t) => t.count > 0)
      .sort((a, b) => b.count - a.count);
  });

  protected readonly monthBars = computed(() => {
    const r = this.recap();
    if (!r) return [];
    const values = r.months.map((n, i) => n + r.monthEpisodes[i] / 10);
    const max = Math.max(1, ...values);
    const top = values.indexOf(max);
    return values.map((v, i) => ({ letter: MONTH_LETTERS[i], height: Math.max(4, (v / max) * 100), top: i === top }));
  });

  protected readonly starBars = computed(() => {
    const d = this.recap()?.ratings.distribution ?? [];
    const max = Math.max(1, ...d);
    return d.map((n, i) => ({ rating: (i + 1) / 2, count: n, height: Math.max(3, (n / max) * 100) }));
  });

  // The pixel squares of the streak slide, one per day, up to a month and a half
  protected readonly streakDays = computed(() =>
    Array.from({ length: Math.min(this.recap()?.streak?.days ?? 0, 45) }, (_, i) => i)
  );

  protected readonly genreMax = computed(() => Math.max(1, ...(this.recap()?.genres ?? []).map((g) => g.count)));

  constructor() {
    effect((onCleanup) => {
      const year = Number(this.year());
      this.recap.set(null);
      this.error.set('');
      this.index.set(0);
      const sub = this.api.get(this.username(), year).subscribe({
        next: (r) => {
          this.recap.set(r);
          this.restart();
        },
        error: (err) =>
          this.error.set(err?.error?.error ?? 'Could not put this recap together right now. Please try again.'),
      });
      onCleanup(() => sub.unsubscribe());
    });

    // The story covers the whole page, so the page underneath shouldn't scroll
    document.body.style.overflow = 'hidden';
    this.story.active.set(true);
  }

  ngOnDestroy() {
    document.body.style.overflow = '';
    this.story.active.set(false);
    clearTimeout(this.holdTimer);
  }

  private restart() {
    this.paused.set(false);
    this.run.update((n) => n + 1);
  }

  protected go(i: number) {
    const last = this.slides().length - 1;
    this.index.set(Math.max(0, Math.min(last, i)));
    this.restart();
  }

  protected next() {
    if (this.index() < this.slides().length - 1) this.go(this.index() + 1);
  }

  protected prev() {
    this.go(this.index() - 1);
  }

  // The bar on top finished filling: on to the next slide (the last one waits for you)
  protected onTimerEnd() {
    if (this.slide() !== 'summary') this.next();
  }

  // Tap the left side to go back, anywhere else to go on; press and hold to pause
  protected onPointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('a, button')) return;
    this.pressedAt = Date.now();
    this.holdTimer = setTimeout(() => this.paused.set(true), HOLD_MS);
  }

  protected onPointerUp(event: PointerEvent) {
    if (!this.pressedAt) return;
    clearTimeout(this.holdTimer);
    const held = Date.now() - this.pressedAt >= HOLD_MS;
    this.pressedAt = 0;
    if (held) {
      this.paused.set(false);
      return;
    }
    const target = event.currentTarget as HTMLElement;
    const left = event.clientX - target.getBoundingClientRect().left < target.clientWidth * 0.3;
    if (left) this.prev();
    else this.next();
  }

  protected onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') this.next();
    else if (event.key === 'ArrowLeft') this.prev();
    else if (event.key === ' ') {
      event.preventDefault();
      this.paused.update((p) => !p);
    } else if (event.key === 'Escape') this.close();
  }

  protected close() {
    void this.router.navigate(['/u', this.username()]);
  }

  protected async share() {
    const r = this.recap();
    if (!r) return;
    const url = location.href;
    const text = r.isMe ? `My ${r.year} on completionist 🎉` : `${this.name()}'s ${r.year} on completionist 🎉`;
    try {
      if (navigator.share) {
        await navigator.share({ title: text, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      this.toast.show('Link copied! Anyone signed in can watch it.');
    } catch {
      // closed the share sheet
    }
  }

  protected day(date: string) {
    return dayFormat.format(new Date(`${date}T12:00:00Z`));
  }

  protected stars(rating: number) {
    return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
  }

  // "That's 52 days, nonstop" for big numbers, something smaller for small ones
  protected hoursLine(hours: number) {
    if (hours >= 48) return `That's ${Math.round(hours / 24)} whole days, nonstop.`;
    if (hours >= 10) return `That's ${Math.round(hours / 2)} two-hour movies' worth.`;
    return 'Every minute well spent.';
  }

  // "10,338 pages: about 34 trips through a 300-page paperback"
  protected pagesLine(pages: number) {
    if (pages >= 3000) return `That's a stack about ${Math.round(pages / 300)} paperbacks tall.`;
    if (pages >= 600) return `Roughly ${Math.round(pages / 250)} hours of reading.`;
    return 'Every page counts.';
  }

  protected plural(n: number, one: string, many: string) {
    return `${n.toLocaleString()} ${n === 1 ? one : many}`;
  }
}
