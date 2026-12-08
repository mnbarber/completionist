import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Completion, detailLink, rewatchTag } from '../models/completion';
import { StarRating } from '../star-rating/star-rating';

@Component({
  selector: 'app-movie-card',
  imports: [DatePipe, RouterLink, StarRating],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.css',
})
export class MovieCard {
  completion = input.required<Completion>();
  username = input<string>();
  editable = input(true);
  remove = output<string>();
  started = output<string>();
  finished = output<string>();
  rated = output<number>();
  edit = output<string>();

  protected onRated(rating: number | null) {
    if (rating !== null) this.rated.emit(rating);
  }
  protected readonly detailLink = detailLink;
  protected readonly rewatchTag = rewatchTag;
}