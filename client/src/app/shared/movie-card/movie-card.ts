import { FinishedDatePipe } from '../finish-date/finished-date.pipe';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Completion, detailLink, dropHint, historyLabel, rewatchTag, timesLabel } from '../../models/completion';
import { StarRating } from '../star-rating/star-rating';
import { EpisodeGrid } from '../episode-grid/episode-grid';
import { GridCell } from '../../models/episode';
import { AchievementGrid } from '../achievement-grid/achievement-grid';
import { AchievementSet } from '../../models/steam';

@Component({
  selector: 'app-movie-card',
  imports: [FinishedDatePipe, RouterLink, StarRating, EpisodeGrid, AchievementGrid],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.css',
})
export class MovieCard {
  completion = input.required<Completion>();
  username = input<string>();
  editable = input(true);
  episodeCells = input<GridCell[]>();
  achievements = input<AchievementSet>(); // Steam games you're playing or finished
  remove = output<string>();
  started = output<string>();
  finished = output<string>();
  dropped = output<string>();
  resumed = output<string>();
  rated = output<number>();
  history = output<string>();

  protected onRated(rating: number | null) {
    if (rating !== null) this.rated.emit(rating);
  }
  protected readonly detailLink = detailLink;
  protected readonly rewatchTag = rewatchTag;
  protected readonly historyLabel = historyLabel;
  protected readonly timesLabel = timesLabel;
  protected readonly dropHint = dropHint;
}