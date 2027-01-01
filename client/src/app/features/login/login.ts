import { Spinner } from '../../shared/spinner/spinner';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-login',
  imports: [Spinner, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(Auth);

  mode = signal<'signin' | 'signup'>('signin');
  error = signal('');
  busy = signal(false);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  toggleMode() {
    this.mode.update((m) => (m === 'signin' ? 'signup' : 'signin'));
    this.error.set('');
  }

  async submit() {
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    await this.run(() =>
      this.mode() === 'signup'
        ? this.auth.signUp(email, password)
        : this.auth.signIn(email, password)
    );
  }

  async google() {
    await this.run(() => this.auth.signInWithGoogle());
  }

  private async run(action: () => Promise<unknown>) {
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (err: any) {
      this.error.set(this.friendlyMessage(err?.code));
    } finally {
      this.busy.set(false);
    }
  }

  private friendlyMessage(code: string | undefined) {
    switch (code) {
      case 'auth/invalid-credential':
        return 'Incorrect email or password.';
      case 'auth/email-already-in-use':
        return 'An account with that email already exists.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please try again later.';
      case 'auth/popup-closed-by-user':
        return '';
      default:
        return 'Something went wrong. Please try again.';
    }
  }
}