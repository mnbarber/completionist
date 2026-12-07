import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PeopleApi } from '../people-api';

@Component({
  selector: 'app-profile-edit',
  imports: [ReactiveFormsModule],
  templateUrl: './profile-edit.html',
  styleUrl: './profile-edit.css',
})
export class ProfileEdit implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(PeopleApi);

  displayName = input('');
  bio = input('');
  saved = output<{ displayName: string; bio: string }>();
  cancelled = output<void>();

  busy = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    displayName: ['', Validators.maxLength(40)],
    bio: ['', Validators.maxLength(160)],
  });

  ngOnInit() {
    this.form.setValue({ displayName: this.displayName(), bio: this.bio() });
  }

  save() {
    if (this.form.invalid) return;
    this.busy.set(true);
    this.error.set('');

    const { displayName, bio } = this.form.getRawValue();
    this.api.updateProfile(displayName, bio).subscribe({
      next: (p) => {
        this.busy.set(false);
        this.saved.emit({ displayName: p.displayName, bio: p.bio });
      },
      error: (err) => {
        this.error.set(err.error?.error ?? 'Could not save. Please try again.');
        this.busy.set(false);
      },
    });
  }
}