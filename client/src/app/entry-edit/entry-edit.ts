import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Completion, EntryChanges, seenBeforeLabel } from '../models/completion';
import { StarRating } from '../star-rating/star-rating';

@Component({
  selector: 'app-entry-edit',
  imports: [ReactiveFormsModule, StarRating],
  templateUrl: './entry-edit.html',
  styleUrl: './entry-edit.css',
})
export class EntryEdit implements OnInit {
  private fb = inject(FormBuilder);

  entry = input.required<Completion>();
  saved = output<EntryChanges>();
  cancelled = output<void>();

  protected readonly isDone = computed(() => this.entry().status === 'done');
  protected readonly seenBefore = computed(() => seenBeforeLabel(this.entry().mediaType));

  form = this.fb.nonNullable.group({
    rating: [0, [Validators.min(0), Validators.max(5)]],
    hasDate: [false],
    finishedOn: [new Date().toLocaleDateString('en-CA')],
    rewatch: [false],
    notes: ['', Validators.maxLength(2000)],
  });

  ngOnInit() {
    const e = this.entry();
    this.form.setValue({
      rating: e.rating ?? 0,
      hasDate: Boolean(e.finishedOn),
      finishedOn: e.finishedOn ?? new Date().toLocaleDateString('en-CA'),
      rewatch: e.rewatch ?? false,
      notes: e.notes ?? '',
    });
  }

  protected dateMissing() {
    const v = this.form.getRawValue();
    return this.isDone() && v.hasDate && !v.finishedOn;
  }

  protected setRating(rating: number | null) {
    if (rating !== null) this.form.controls.rating.setValue(rating);
  }

  save() {
    if (this.form.invalid || this.dateMissing()) return;
    const v = this.form.getRawValue();

    // Entries you haven't finished only have notes to edit
    if (!this.isDone()) {
      this.saved.emit({ notes: v.notes });
      return;
    }

    this.saved.emit({
      rating: v.rating > 0 ? v.rating : undefined,
      finishedOn: v.hasDate ? v.finishedOn : null, // null removes the date
      rewatch: v.rewatch,
      notes: v.notes,
    });
  }
}