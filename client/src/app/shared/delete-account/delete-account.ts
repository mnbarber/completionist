import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PeopleApi } from '../../services/people-api';
import { Auth } from '../../core/auth';
import { Toast } from '../../core/toast';
import { ModalDialog } from '../modal-dialog/modal-dialog';
import { Spinner } from '../spinner/spinner';

// "Delete my account", with a popup that asks you to type your username first
@Component({
  selector: 'app-delete-account',
  imports: [ModalDialog, Spinner],
  templateUrl: './delete-account.html',
  styleUrl: './delete-account.css',
})
export class DeleteAccount {
  private people = inject(PeopleApi);
  private auth = inject(Auth);
  private toast = inject(Toast);
  private router = inject(Router);

  protected readonly username = this.people.username;
  protected readonly open = signal(false);
  protected readonly typed = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  // The delete button only wakes up once the username matches
  protected readonly matches = computed(
    () => this.typed().trim().toLowerCase().replace(/^@/, '') === this.username()
  );

  protected start() {
    this.typed.set('');
    this.error.set('');
    this.open.set(true);
  }

  protected close() {
    if (!this.busy()) this.open.set(false);
  }

  protected confirm() {
    if (!this.matches() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');

    this.people.deleteAccount(this.typed().trim()).subscribe({
      next: async () => {
        this.open.set(false);
        await this.auth.signOut();
        await this.router.navigate(['/']);
        this.toast.show('Your account and everything in it has been deleted. Take care!');
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err.error?.error ?? 'Could not delete your account. Please try again.');
      },
    });
  }
}
