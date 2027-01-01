import { Component, OnInit, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ListInput, Visibility } from '../../models/list';

@Component({
  selector: 'app-list-form',
  imports: [ReactiveFormsModule],
  templateUrl: './list-form.html',
  styleUrl: './list-form.css',
})
export class ListForm implements OnInit {
  private readonly fb = inject(FormBuilder);

  readonly initial = input<ListInput | null>(null);
  readonly heading = input('New list');
  readonly submitLabel = input('Create list');

  readonly saved = output<ListInput>();
  readonly cancelled = output<void>();

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(80)]],
    description: ['', Validators.maxLength(500)],
    visibility: ['public' as Visibility],
    ranked: [false],
  });

  ngOnInit() {
    const initial = this.initial();
    if (initial) this.form.setValue(initial);
  }

  protected submit() {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saved.emit({ ...v, title: v.title.trim() });
  }
}