import { Spinner } from '../../shared/spinner/spinner';
import { Component, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ListCard } from '../../shared/list-card/list-card';
import { ListForm } from '../../shared/list-form/list-form';
import { ModalDialog } from '../../shared/modal-dialog/modal-dialog';
import { ListInput, ListScope, ListSort, ListSummary } from '../../models/list';
import { ListsApi } from '../../services/lists-api';
import { Toast } from '../../core/toast';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-lists',
  imports: [Spinner, ListCard, ListForm, ModalDialog],
  templateUrl: './lists.html',
  styleUrl: './lists.css',
})
export class Lists {
  protected readonly auth = inject(Auth);
  private readonly api = inject(ListsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);

  protected readonly scopes: { id: ListScope; label: string }[] = [
    { id: 'discover', label: 'Discover' },
    { id: 'following', label: 'Following' },
    { id: 'mine', label: 'My lists' },
  ];

  protected readonly scope = signal<ListScope>('discover');
  protected readonly sort = signal<ListSort>('popular');
  protected readonly lists = signal<ListSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly creating = signal(false);

  constructor() {
    effect((onCleanup) => {
      const scope = this.scope();
      const sort = this.sort();
      this.loading.set(true);
      this.error.set('');

      const sub = this.api.summaries(scope, sort).subscribe({
        next: (lists) => {
          this.lists.set(lists);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load lists.');
          this.loading.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected create(input: ListInput) {
    this.api.create(input).subscribe({
      next: (list) => {
        this.creating.set(false);
        void this.router.navigate(['/lists', list.id]);
      },
      error: (err) => this.toast.show(err.error?.error ?? 'Could not create that list.', 'error'),
    });
  }
}