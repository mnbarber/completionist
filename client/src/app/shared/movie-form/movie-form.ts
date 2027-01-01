import { Component, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Completion, seenBeforeLabel } from '../../models/completion';
import { SearchResult } from '../../models/search-result';
import { StarRating } from '../star-rating/star-rating';
import { FinishDate } from '../finish-date/finish-date';

@Component({
  selector: 'app-movie-form',
  imports: [ReactiveFormsModule, StarRating, FinishDate],
  templateUrl: './movie-form.html',
  styleUrl: './movie-form.css',
})
export class MovieForm {
  private fb = inject(FormBuilder);

  item = input.required<SearchResult>();
  added = output<Omit<Completion, 'id'>>();
  cancelled = output<void>();

  form = this.fb.nonNullable.group({
    rating: [3, [Validators.required, Validators.min(0.5), Validators.max(5)]],
    hasDate: [true],
    finishedOn: [new Date().toLocaleDateString('en-CA')],
    rewatch: [false],
    review: ['', Validators.maxLength(5000)],
    spoiler: [false],
  });

  protected seenBefore() {
    return seenBeforeLabel(this.item().mediaType);
  }

  // The date box is on, but nothing is in it
  protected dateMissing() {
    const v = this.form.getRawValue();
    return v.hasDate && !v.finishedOn;
  }

  setRating(rating: number | null) {
    if (rating !== null) this.form.controls.rating.setValue(rating);
  }

  submit() {
    if (this.form.invalid || this.dateMissing()) return;

    const r = this.item();
    const { rating, hasDate, finishedOn, rewatch, review, spoiler } = this.form.getRawValue();

    this.added.emit({
      mediaType: r.mediaType,
      status: 'done',
      title: r.title,
      year: r.year ?? undefined,
      creator: r.creator ?? undefined,
      externalId: r.externalId,
      posterUrl: r.posterUrl ?? undefined,
      rating,
      finishedOn: hasDate ? finishedOn : undefined,
      rewatch,
      review: review.trim() || undefined,
      spoiler: review.trim() ? spoiler : undefined,
    });
  }
}