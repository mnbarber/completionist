import { FinishedDatePipe } from '../finish-date/finished-date.pipe';
import { Component, ElementRef, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { REACTIONS, ReactionCount, ReactionKey, Review } from '../../models/review';
import { ReviewsApi } from '../../services/reviews-api';
import { Toast } from '../../core/toast';
import { StarRating } from '../star-rating/star-rating';
import { MediaType, rewatchTag } from '../../models/completion';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-review-card',
  imports: [FinishedDatePipe, DatePipe, RouterLink, StarRating],
  templateUrl: './review-card.html',
  styleUrl: './review-card.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'pickerOpen.set(false)',
  },
})
export class ReviewCard {
  protected readonly auth = inject(Auth);
  review = input.required<Review>();
  liked = output<void>();
  edit = output<void>();
  remove = output<void>();
  mediaType = input.required<MediaType>();
  protected readonly rewatchTag = rewatchTag;

  protected readonly revealed = signal(false);

  private api = inject(ReviewsApi);
  private toast = inject(Toast);
  private host = inject(ElementRef<HTMLElement>);

  protected readonly palette = REACTIONS;
  protected readonly pickerOpen = signal(false);
  private readonly busy = signal(false);

  // Starts from the server's counts, then changes right away when you click
  protected readonly reactions = linkedSignal<ReactionCount[]>(() => this.review().reactions ?? []);

  protected readonly chips = computed(() =>
    this.reactions().map((r) => {
      const info = REACTIONS.find((p) => p.key === r.key)!;
      const others = r.count - (r.mine ? 1 : 0);
      const who = r.mine
        ? others > 0 ? `You and ${others} ${others === 1 ? 'other' : 'others'}` : 'You'
        : `${r.count} ${r.count === 1 ? 'person' : 'people'}`;
      return { ...r, emoji: info.emoji, title: `${who} reacted ${info.label.toLowerCase()}` };
    })
  );

  protected isMineReaction(key: ReactionKey): boolean {
    return this.reactions().some((r) => r.key === key && r.mine);
  }

  protected toggleReaction(key: ReactionKey) {
    if (this.auth.needLogin()) return;
    if (this.review().isMine || this.busy()) return;
    this.pickerOpen.set(false);

    const before = this.reactions();
    const adding = !this.isMineReaction(key);
    this.reactions.set(applyToggle(before, key, adding));

    this.busy.set(true);
    const id = this.review().id;
    const request = adding ? this.api.react(id, key) : this.api.unreact(id, key);
    request.subscribe({
      next: ({ reactions }) => {
        this.reactions.set(reactions);
        this.busy.set(false);
      },
      error: () => {
        this.reactions.set(before);
        this.busy.set(false);
        this.toast.show('Could not save that reaction. Please try again.', 'error');
      },
    });
  }

  protected onDocumentClick(event: MouseEvent) {
    if (this.pickerOpen() && !this.host.nativeElement.contains(event.target as Node)) {
      this.pickerOpen.set(false);
    }
  }

  // Other people's spoiler reviews stay hidden until you ask to see them
  protected readonly hidden = computed(
    () => this.review().spoiler && !this.review().isMine && !this.revealed()
  );
}
// The counts as they'll be once the click goes through, kept in the palette's order
function applyToggle(list: ReactionCount[], key: ReactionKey, adding: boolean): ReactionCount[] {
  const current = list.find((r) => r.key === key);
  const changed: ReactionCount = {
    key,
    count: (current?.count ?? 0) + (adding ? 1 : -1),
    mine: adding,
  };
  const rest = list.filter((r) => r.key !== key);
  const next = changed.count > 0 ? [...rest, changed] : rest;
  const order = REACTIONS.map((r) => r.key);
  return next.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}
