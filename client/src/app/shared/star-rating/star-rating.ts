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

  // Is star number n completely filled, half filled, or empty?
  protected fill(n: number): 'full' | 'half' | 'empty' {
    const v = this.value() ?? 0;
    if (v >= n) return 'full';
    if (v >= n - 0.5) return 'half';
    return 'empty';
  }

  protected describe(rating: number) {
    return `${rating} ${rating === 1 ? 'star' : 'stars'}`;
  }

  protected pick(rating: number) {
    if (this.value() === rating) {
      // Clicking the current rating again clears it, if clearing is allowed
      if (this.clearable()) this.rated.emit(null);
      return;
    }
    this.rated.emit(rating);
  }
}