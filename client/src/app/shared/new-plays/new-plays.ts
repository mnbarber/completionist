import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CompletionApi } from '../../services/completion-api';
import { PlayPrompt } from '../../models/plex';
import { PlexSync } from '../../services/plex-sync';
import { StarRating } from '../star-rating/star-rating';
import { StoryMode } from '../../core/story-mode';

const THRESHOLD = 110; // how far to drag before it counts as a swipe
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Component({
  selector: 'app-new-plays',
  imports: [DatePipe, StarRating],
  templateUrl: './new-plays.html',
  styleUrl: './new-plays.css',
})
export class NewPlays {
  protected readonly plex = inject(PlexSync);
  private library = inject(CompletionApi);
  private story = inject(StoryMode);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  // The card in front, and the answers being filled in for it
  protected readonly rating = signal(0);
  protected readonly review = signal('');
  protected readonly spoiler = signal(false);
  protected readonly showReview = signal(false);
  protected readonly showOverview = signal(false);

  // Swiping
  protected readonly dragX = signal(0);
  protected readonly dragging = signal(false);
  protected readonly instant = signal(false);
  protected readonly busy = signal(false);
  protected readonly nudge = signal(false);
  private startX = 0;

  protected readonly startCount = signal(0);
  protected readonly stats = signal({ rated: 0, skipped: 0 });

  protected readonly current = computed(() => this.plex.queue()[0] ?? null);
  protected readonly next = computed(() => this.plex.queue()[1] ?? null);
  protected readonly position = computed(
    () => Math.max(1, this.startCount() - this.plex.queue().length + 1)
  );
  protected readonly saveHint = computed(() => Math.min(Math.max(this.dragX(), 0) / THRESHOLD, 1));
  protected readonly skipHint = computed(() => Math.min(Math.max(-this.dragX(), 0) / THRESHOLD, 1));

  constructor() {
    // Open and close the native dialog as the service says so
    effect(() => {
      const dlg = this.dialog().nativeElement;
      const open = this.plex.modalOpen() && !this.story.active();

      if (open && !dlg.open) {
        untracked(() => {
          this.startCount.set(this.plex.queue().length);
          this.stats.set({ rated: 0, skipped: 0 });
          this.resetCard();
        });
        dlg.showModal();
      } else if (!open && dlg.open) {
        dlg.close();
      }
    });

    // The server sends at most 100 cards at a time, so fetch more when the deck runs out
    effect(() => {
      if (this.plex.modalOpen() && this.plex.queue().length === 0 && this.plex.queueCount() > 0) {
        untracked(() => void this.plex.loadQueue());
      }
    });
  }

  private resetCard() {
    this.rating.set(0);
    this.review.set('');
    this.spoiler.set(false);
    this.showReview.set(false);
    this.showOverview.set(false);
  }

  protected setRating(rating: number | null) {
    if (rating !== null) this.rating.set(rating);
  }

  // Dragging starts on the card itself, not on its buttons, stars, or text box
  protected onPointerDown(event: PointerEvent) {
    if (this.busy()) return;
    if ((event.target as HTMLElement).closest('textarea, button, input, label, app-star-rating')) return;

    this.startX = event.clientX;
    this.dragging.set(true);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent) {
    if (this.dragging()) this.dragX.set(event.clientX - this.startX);
  }

  protected onPointerUp() {
    if (!this.dragging()) return;
    this.dragging.set(false);

    const dx = this.dragX();
    if (dx > THRESHOLD) void this.save();
    else if (dx < -THRESHOLD) void this.skip();
    else this.dragX.set(0); // not far enough: spring back
  }

  protected onKey(event: KeyboardEvent) {
    const typing = (event.target as HTMLElement).closest('textarea, input');
    if (typing) return;
    if (event.key === 'ArrowRight') void this.save();
    if (event.key === 'ArrowLeft') void this.skip();
  }

  protected async save() {
    const card = this.current();
    if (!card || this.busy()) return;

    // A swipe right with no rating shakes the card instead
    if (this.rating() === 0) {
      this.dragX.set(0);
      this.nudge.set(true);
      setTimeout(() => this.nudge.set(false), 500);
      return;
    }

    const input = {
      rating: this.rating(),
      review: card.kind === 'movie' && this.review().trim() ? this.review() : undefined,
      spoiler: this.spoiler(),
    };
    await this.advance(1, () => this.plex.ratePrompt(card, input), 'rated');
  }

  protected async skip() {
    const card = this.current();
    if (!card || this.busy()) return;
    await this.advance(-1, () => this.plex.skipPrompt(card), 'skipped');
  }

  protected async skipShow(card: PlayPrompt) {
    if (this.busy()) return;
    await this.advance(-1, () => this.plex.skipShow(card), 'skipped');
  }

  // Fly the card off to one side, update the server, then bring up the next one
  private async advance(direction: 1 | -1, action: () => Promise<boolean>, key: 'rated' | 'skipped') {
    this.busy.set(true);
    this.dragX.set(direction * 700);
    await wait(180);

    const ok = await action();

    this.instant.set(true); // the next card appears in place, with no sliding
    this.dragX.set(0);
    if (ok) {
      this.stats.update((s) => ({ ...s, [key]: s[key] + 1 }));
      this.resetCard();
    }
    setTimeout(() => this.instant.set(false), 60);
    this.busy.set(false);
  }

  protected close() {
    this.plex.modalOpen.set(false);
  }

  protected onClosed() {
    this.plex.modalOpen.set(false);
    if (this.stats().rated > 0) this.library.load();
    void this.plex.loadQueue(); // keeps the header button's count right
  }
}