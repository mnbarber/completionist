import { Spinner } from '../spinner/spinner';
import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { Person } from '../../models/person';
import { Toast } from '../../core/toast';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-person-row',
  imports: [Spinner, RouterLink],
  templateUrl: './person-row.html',
  styleUrl: './person-row.css',
})
export class PersonRow {
  protected readonly auth = inject(Auth);
  private api = inject(PeopleApi);
  private toast = inject(Toast);

  person = input.required<Person>();

  // Starts from what the server said, but can change when you click
  protected readonly following = linkedSignal(() => this.person().isFollowing);
  protected readonly busy = signal(false);

  protected toggle() {
    if (this.auth.needLogin()) return;
    const name = this.person().username;
    const request = this.following() ? this.api.unfollow(name) : this.api.follow(name);

    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.following.update((f) => !f);
        this.busy.set(false);
      },
      error: () => {
        this.toast.show('Could not update that. Please try again.', 'error');
        this.busy.set(false);
      },
    });
  }
}