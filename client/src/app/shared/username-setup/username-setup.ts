import { Spinner } from '../spinner/spinner';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PeopleApi } from '../../services/people-api';

@Component({
  selector: 'app-username-setup',
  imports: [Spinner, FormsModule],
  templateUrl: './username-setup.html',
  styleUrl: './username-setup.css',
})
export class UsernameSetup {
  private api = inject(PeopleApi);

  username = '';
  error = signal('');
  busy = signal(false);

  save() {
    const name = this.username.trim().toLowerCase();
    if (!name) return;

    this.busy.set(true);
    this.error.set('');

    this.api.createProfile(name).subscribe({
      next: () => this.busy.set(false),
      error: (err) => {
        this.error.set(err.error?.error ?? 'Something went wrong. Please try again.');
        this.busy.set(false);
      },
    });
  }
}