import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Spinner } from '../../shared/spinner/spinner';
import { SteamSync, summary } from '../../services/steam-sync';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-steam-page',
  imports: [Spinner, DatePipe],
  templateUrl: './steam-page.html',
  styleUrl: './steam-page.css',
})
export class SteamPage implements OnInit {
  protected readonly steam = inject(SteamSync);
  private toast = inject(Toast);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  protected readonly profile = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  ngOnInit() {
    const query = this.route.snapshot.queryParamMap;
    if (query.has('openid.mode')) {
      // Back from signing in on Steam
      const params: Record<string, string> = {};
      for (const key of query.keys) {
        if (key.startsWith('openid.')) params[key] = query.get(key) ?? '';
      }
      // Tidy the address bar, so a refresh doesn't try the same sign-in twice
      void this.router.navigate([], { replaceUrl: true, queryParams: {} });
      void this.finishSignIn(params);
    } else {
      void this.steam.refresh();
    }
  }

  protected async signIn() {
    this.busy.set(true);
    this.error.set('');
    try {
      window.location.href = await this.steam.startSignIn();
    } catch {
      this.error.set('Could not reach Steam. Please try again.');
      this.busy.set(false);
    }
  }

  private async finishSignIn(params: Record<string, string>) {
    this.busy.set(true);
    try {
      await this.steam.finishSignIn(params);
      await this.firstSync();
    } catch (err) {
      const e = err as { error?: { error?: string } };
      this.error.set(e.error?.error ?? 'Could not finish signing in through Steam. Please try again.');
      await this.steam.refresh();
    } finally {
      this.busy.set(false);
    }
  }

  protected async connectProfile() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.steam.connectProfile(this.profile());
      this.profile.set('');
      await this.firstSync();
    } catch (err) {
      const e = err as { error?: { error?: string } };
      this.error.set(e.error?.error ?? 'Could not connect that profile. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  // Bring everything over straight away, so you can see it worked
  private async firstSync() {
    const r = await this.steam.run();
    if (r) this.toast.show(`Connected to Steam. ${capitalized(summary(r))}.`);
    if (this.steam.queueCount() > 0) this.steam.modalOpen.set(true);
  }

  protected async retry() {
    await this.steam.retryUnmatched();
    await this.steam.run();
  }

  protected async disconnect() {
    if (!window.confirm('Disconnect Steam? Games that already came across stay in your library.')) return;
    await this.steam.disconnect();
  }
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
