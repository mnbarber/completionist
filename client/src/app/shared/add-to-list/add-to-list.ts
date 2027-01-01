import { Spinner } from '../spinner/spinner';
import { Component, inject, input, signal } from '@angular/core';
import { ListForm } from '../list-form/list-form';
import { ListsApi } from '../../services/lists-api';
import { ModalDialog } from '../modal-dialog/modal-dialog';
import { ListInput, ListSummary, toListItem } from '../../models/list';
import { SearchResult } from '../../models/search-result';
import { Toast } from '../../core/toast';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-add-to-list',
  imports: [Spinner, ModalDialog, ListForm],
  templateUrl: './add-to-list.html',
  styleUrl: './add-to-list.css',
})
export class AddToList {
  protected readonly auth = inject(Auth);
  private readonly api = inject(ListsApi);
  private readonly toast = inject(Toast);

  readonly item = input.required<SearchResult>();

  protected readonly open = signal(false);
  protected readonly lists = signal<ListSummary[] | null>(null);
  protected readonly creating = signal(false);
  protected readonly busyId = signal<string | null>(null);

  protected show() {
    if (this.auth.needLogin()) return;
    this.open.set(true);
    this.creating.set(false);
    this.load();
  }

  private load() {
    const it = this.item();
    this.api.summaries('mine', 'newest', { mediaType: it.mediaType, externalId: it.externalId }).subscribe({
      next: (lists) => this.lists.set(lists),
      error: () => this.toast.show('Could not load your lists.', 'error'),
    });
  }

  protected toggle(list: ListSummary) {
    const it = this.item();
    this.busyId.set(list.id);

    const done = () => {
      this.lists.update((ls) => ls?.map((l) => (l.id === list.id ? { ...l, contains: !l.contains } : l)) ?? null);
      this.busyId.set(null);
    };
    const fail = (err: { error?: { error?: string } }) => {
      this.toast.show(err.error?.error ?? 'Could not update that list.', 'error');
      this.busyId.set(null);
    };

    if (list.contains) {
      this.api.removeItem(list.id, it).subscribe({ next: done, error: fail });
    } else {
      this.api.addItem(list.id, toListItem(it)).subscribe({ next: done, error: fail });
    }
  }

  protected create(input: ListInput) {
    this.api.create(input).subscribe({
      next: (created) =>
        this.api.addItem(created.id, toListItem(this.item())).subscribe({
          next: () => {
            this.creating.set(false);
            this.load();
          },
          error: () => this.toast.show('The list was made, but adding failed.', 'error'),
        }),
      error: (err) => this.toast.show(err.error?.error ?? 'Could not create that list.', 'error'),
    });
  }
}