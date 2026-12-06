import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PeopleApi } from '../people-api';
import { Person } from '../models/person';

@Component({
  selector: 'app-people',
  imports: [FormsModule, RouterLink],
  templateUrl: './people.html',
  styleUrl: './people.css',
})
export class People {
  private api = inject(PeopleApi);

  query = '';
  results = signal<Person[]>([]);
  loading = signal(false);
  searched = signal(false);

  search() {
    const q = this.query.trim();
    if (!q) return;

    this.loading.set(true);
    this.api.search(q).subscribe({
      next: (data) => {
        this.results.set(data);
        this.searched.set(true);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  toggleFollow(person: Person) {
    const request = person.isFollowing
      ? this.api.unfollow(person.username)
      : this.api.follow(person.username);

    request.subscribe({
      next: () =>
        this.results.update((list) =>
          list.map((p) =>
            p.username === person.username ? { ...p, isFollowing: !p.isFollowing } : p
          )
        ),
      error: (err) => console.error('Follow action failed', err),
    });
  }
}