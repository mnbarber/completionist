import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PeopleApi } from '../people-api';
import { Person } from '../models/person';
import { PersonRow } from '../person-row/person-row';

@Component({
  selector: 'app-people',
  imports: [FormsModule, PersonRow],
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
}