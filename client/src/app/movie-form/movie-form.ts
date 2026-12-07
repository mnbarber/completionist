import { Component, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Completion } from '../models/completion';
import { SearchResult } from '../models/search-result';
import { StarRating } from '../star-rating/star-rating';

@Component({
  selector: 'app-movie-form',
  imports: [ReactiveFormsModule, StarRating],
  templateUrl: './movie-form.html',
  styleUrl: './movie-form.css',
})
export class MovieForm {
  private fb = inject(FormBuilder);

  item = input.required<SearchResult>();
  added = output<Omit<Completion, 'id'>>();
  cancelled = output<void>();

  form = this.fb.nonNullable.group({
    rating: [3, [Validators.required, Validators.min(1), Validators.max(5)]],
    finishedOn: [new Date().toLocaleDateString('en-CA'), Validators.required],
    notes: [''],
  });

  setRating(rating: number | null) {
    if (rating !== null) this.form.controls.rating.setValue(rating);
  }

  submit() {
    if (this.form.invalid) return;
    const r = this.item();
    this.added.emit({
      mediaType: r.mediaType,
      status: 'done',
      title: r.title,
      year: r.year ?? undefined,
      creator: r.creator ?? undefined,
      externalId: r.externalId,
      posterUrl: r.posterUrl ?? undefined,
      ...this.form.getRawValue(),
    });
  }
}