import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-star-rating',
  templateUrl: './star-rating.html',
  styleUrl: './star-rating.css',
})
export class StarRating {
  value = input<number | undefined>(undefined);
  disabled = input(false);
  viewOnly = input(false);
  clearable = input(true);
  label = input('Rating');
  rated = output<number | null>();

  protected readonly stars = [1, 2, 3, 4, 5];

  protected pick(n: number) {
    if (this.value() === n) {
      // Clicking the current rating again clears it, if clearing is allowed
      if (this.clearable()) this.rated.emit(null);
      return;
    }
    this.rated.emit(n);
  }
}