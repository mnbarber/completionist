import { Spinner } from '../../shared/spinner/spinner';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { PeopleOverview, Person } from '../../models/person';
import { PersonRow } from '../../shared/person-row/person-row';

// How many of the people you follow show before "Show all"
const FOLLOWING_PREVIEW = 8;

@Component({
  selector: 'app-people',
  imports: [Spinner, FormsModule, RouterLink, PersonRow],
  templateUrl: './people.html',
  styleUrl: './people.css',
})
export class People implements OnInit {
  private api = inject(PeopleApi);

  query = '';
  results = signal<Person[]>([]);
  loading = signal(false);
  searched = signal(false);

  protected readonly overview = signal<PeopleOverview | null>(null);
  protected readonly overviewLoading = signal(true);
  protected readonly overviewError = signal('');
  protected readonly showAllFollowing = signal(false);

  protected readonly following = computed(() => {
    const all = this.overview()?.following ?? [];
    return this.showAllFollowing() ? all : all.slice(0, FOLLOWING_PREVIEW);
  });
  protected readonly moreFollowing = computed(
    () => (this.overview()?.following.length ?? 0) > FOLLOWING_PREVIEW
  );

  ngOnInit() {
    this.api.overview().subscribe({
      next: (data) => {
        this.overview.set(data);
        this.overviewLoading.set(false);
      },
      error: () => {
        this.overviewError.set('Could not load people right now.');
        this.overviewLoading.set(false);
      },
    });
  }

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

  // Emptying the box puts the page back to your people
  protected queryChanged(value: string) {
    if (!value.trim()) {
      this.results.set([]);
      this.searched.set(false);
    }
  }
}
