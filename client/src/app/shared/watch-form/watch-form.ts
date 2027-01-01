import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MediaType, seenBeforeLabel } from '../../models/completion';
import { WatchInput } from '../../models/watch';
import { StarRating } from '../star-rating/star-rating';
import { FinishDate } from '../finish-date/finish-date';

const today = () => new Date().toLocaleDateString('en-CA');

@Component({
  selector: 'app-watch-form',
  imports: [ReactiveFormsModule, StarRating, FinishDate],
  templateUrl: './watch-form.html',
  styleUrl: './watch-form.css',
})
export class WatchForm implements OnInit {
  private fb = inject(FormBuilder);

  heading = input('Log it');
  submitLabel = input('Save');
  mediaType = input.required<MediaType>();
  initial = input<WatchInput>({});
  saved = output<WatchInput>();
  cancelled = output<void>();

  protected readonly seenBefore = computed(() => seenBeforeLabel(this.mediaType()));

  form = this.fb.nonNullable.group({
    rating: [0, [Validators.min(0), Validators.max(5)]],
    hasDate: [false],
    finishedOn: [today()],
    rewatch: [false],
    review: ['', Validators.maxLength(5000)],
    spoiler: [false],
  });

  ngOnInit() {
    const i = this.initial();
    this.form.setValue({
      rating: i.rating ?? 0,
      hasDate: Boolean(i.finishedOn),
      finishedOn: i.finishedOn ?? today(),
      rewatch: i.rewatch ?? false,
      review: i.review ?? '',
      spoiler: i.spoiler ?? false,
    });
  }

  protected dateMissing() {
    const v = this.form.getRawValue();
    return v.hasDate && !v.finishedOn;
  }

  protected setRating(rating: number | null) {
    this.form.controls.rating.setValue(rating ?? 0);
  }

  save() {
    if (this.form.invalid || this.dateMissing()) return;
    const v = this.form.getRawValue();
    this.saved.emit({
      rating: v.rating > 0 ? v.rating : null,
      finishedOn: v.hasDate ? v.finishedOn : null,
      rewatch: v.rewatch,
      review: v.review, // empty removes an existing review
      spoiler: v.spoiler,
    });
  }
}