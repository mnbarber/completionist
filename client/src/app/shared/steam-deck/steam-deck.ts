import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SteamSync } from '../../services/steam-sync';
import { StarRating } from '../star-rating/star-rating';
import { StoryMode } from '../../core/story-mode';
import { SteamPrompt, playtimeLabel } from '../../models/steam';

// "You played Hollow Knight for 25 hours. Finished it?"
@Component({
  selector: 'app-steam-deck',
  imports: [DatePipe, StarRating],
  templateUrl: './steam-deck.html',
  styleUrl: './steam-deck.css',
})
export class SteamDeck {
  protected readonly steam = inject(SteamSync);
  private story = inject(StoryMode);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly playtime = playtimeLabel;
  protected readonly finishing = signal(false); // "Yes" was picked: show rating and date
  protected readonly rating = signal(0);
  protected readonly finishedOn = signal('');
  protected readonly review = signal('');
  protected readonly busy = signal(false);
  protected readonly startCount = signal(0);
  protected readonly stats = signal({ finished: 0, later: 0, dnf: 0 });

  protected readonly current = computed(() => this.steam.queue()[0] ?? null);
  protected readonly position = computed(() =>
    Math.max(1, this.startCount() - this.steam.queue().length + 1)
  );
  protected readonly today = new Date().toLocaleDateString('en-CA');

  constructor() {
    effect(() => {
      const dlg = this.dialog().nativeElement;
      const open = this.steam.modalOpen() && !this.story.active();
      if (open && !dlg.open) {
        untracked(() => {
          this.startCount.set(this.steam.queue().length);
          this.stats.set({ finished: 0, later: 0, dnf: 0 });
          this.resetCard();
        });
        dlg.showModal();
      } else if (!open && dlg.open) {
        dlg.close();
      }
    });

    // At most 100 come at a time, so fetch more when the deck runs out
    effect(() => {
      if (this.steam.modalOpen() && this.steam.queue().length === 0 && this.steam.queueCount() > 0) {
        untracked(() => void this.steam.loadQueue());
      }
    });
  }

  private resetCard() {
    this.finishing.set(false);
    this.rating.set(0);
    this.review.set('');
    // Most people finish a game the last time they play it
    const card = this.steam.queue()[0];
    this.finishedOn.set(card?.lastPlayed ? new Date(card.lastPlayed).toLocaleDateString('en-CA') : '');
  }

  protected setRating(value: number | null) {
    this.rating.set(value ?? 0);
  }

  protected async save(card: SteamPrompt) {
    if (this.busy()) return;
    this.busy.set(true);
    const ok = await this.steam.finish(card, {
      rating: this.rating() || null,
      finishedOn: this.finishedOn() || null,
      review: this.review(),
    });
    if (ok) this.stats.update((s) => ({ ...s, finished: s.finished + 1 }));
    this.after();
  }

  protected async later(card: SteamPrompt) {
    if (this.busy()) return;
    this.busy.set(true);
    if (await this.steam.later(card)) this.stats.update((s) => ({ ...s, later: s.later + 1 }));
    this.after();
  }

  protected async dnf(card: SteamPrompt) {
    if (this.busy()) return;
    this.busy.set(true);
    if (await this.steam.didNotFinish(card)) this.stats.update((s) => ({ ...s, dnf: s.dnf + 1 }));
    this.after();
  }

  private after() {
    this.resetCard();
    this.busy.set(false);
  }

  protected close() {
    this.steam.modalOpen.set(false);
  }
}
