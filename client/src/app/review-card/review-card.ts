import { Component, computed, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Review } from '../models/review';
import { StarRating } from '../star-rating/star-rating';
import { MediaType, rewatchTag } from '../models/completion';

@Component({
  selector: 'app-review-card',
  imports: [DatePipe, RouterLink, StarRating],
  templateUrl: './review-card.html',
  styleUrl: './review-card.css',
})
export class ReviewCard {
  review = input.required<Review>();
  liked = output<void>();
  edit = output<void>();
  remove = output<void>();
  mediaType = input.required<MediaType>();
  protected readonly rewatchTag = rewatchTag;

  protected readonly revealed = signal(false);

  // Other people's spoiler reviews stay hidden until you ask to see them
  protected readonly hidden = computed(
    () => this.review().spoiler && !this.review().isMine && !this.revealed()
  );
}