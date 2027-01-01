import { Spinner } from '../../shared/spinner/spinner';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { Person } from '../../models/person';
import { PersonRow } from '../../shared/person-row/person-row';

@Component({
  selector: 'app-follow-list',
  imports: [Spinner, RouterLink, PersonRow],
  templateUrl: './follow-list.html',
  styleUrl: './follow-list.css',
})
export class FollowList {
  private api = inject(PeopleApi);

  username = input.required<string>();
  kind = input.required<'followers' | 'following'>();

  protected readonly people = signal<Person[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly title = computed(() =>
    this.kind() === 'followers' ? 'Followers' : 'Following'
  );
  protected readonly emptyMessage = computed(() =>
    this.kind() === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'
  );

  constructor() {
    effect((onCleanup) => {
      const name = this.username();
      const kind = this.kind();

      this.loading.set(true);
      this.error.set('');
      this.people.set([]);

      const sub = this.api.connections(name, kind).subscribe({
        next: (data) => {
          this.people.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load this list.');
          this.loading.set(false);
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }
}