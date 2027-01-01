import { Spinner } from '../../shared/spinner/spinner';
import { Component, OnDestroy, OnInit, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PlexServer } from '../../models/plex';
import { PlexSync } from '../../services/plex-sync';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-plex-page',
  imports: [Spinner, DatePipe],
  templateUrl: './plex-page.html',
  styleUrl: './plex-page.css',
})
export class PlexPage implements OnInit, OnDestroy {
  protected readonly plex = inject(PlexSync);
  private toast = inject(Toast);

  protected readonly signInUrl = signal<string | null>(null);
  protected readonly servers = signal<PlexServer[] | null>(null);
  protected readonly choosing = signal(false);
  protected readonly picked = signal<string | null>(null);
  private alive = true;

  constructor() {
    // Once you're signed in, load the list of servers to choose from
    effect(() => {
      const s = this.plex.status();
      const needsServer = s?.connected && (!s.serverId || this.choosing());
      if (needsServer && this.servers() === null) void this.loadServers();
    });
  }

  ngOnInit() {
    void this.plex.refresh();
  }

  ngOnDestroy() {
    this.alive = false;
  }

  protected async connect() {
    try {
      const { url } = await this.plex.startSignIn();
      this.signInUrl.set(url);

      // Check every 2 seconds, for up to 2 minutes, while you approve it on Plex
      for (let i = 0; i < 60 && this.alive; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (await this.plex.checkSignIn()) {
          this.signInUrl.set(null);
          await this.plex.refresh();
          return;
        }
      }
      if (this.alive) this.toast.show('The Plex sign-in timed out. Please try again.', 'error');
    } catch (err) {
      const e = err as { error?: { error?: string } };
      this.toast.show(e.error?.error ?? 'Could not start the Plex sign-in.', 'error');
    }
    this.signInUrl.set(null);
  }

  private async loadServers() {
    try {
      const list = await this.plex.servers();
      this.servers.set(list);
      this.picked.set(this.plex.status()?.serverId ?? list.find((s) => !s.owned)?.id ?? list[0]?.id ?? null);
    } catch {
      this.toast.show('Could not load your Plex servers.', 'error');
    }
  }

  protected async saveServer() {
    const id = this.picked();
    if (!id) return;
    await this.plex.chooseServer(id);
    this.choosing.set(false);
    this.servers.set(null);
  }

  protected changeServer() {
    this.servers.set(null);
    this.choosing.set(true);
  }

  protected sync(sinceDate: string) {
    // A date from the date box, as the start of that day, in seconds
    const startFrom = sinceDate ? Math.floor(new Date(`${sinceDate}T00:00:00`).getTime() / 1000) : undefined;
    void this.plex.syncAndReview(startFrom);
  }

  protected reviewRecent() {
    void this.plex.backfillQueue();
  }

  protected async retry() {
    await this.plex.retryUnmatched();
    this.toast.show('Ready. Pick a start date if you like, then sync again.');
  }

  protected async disconnect() {
    if (!window.confirm('Disconnect Plex? Your library stays as it is.')) return;
    await this.plex.disconnect();
    this.servers.set(null);
    this.choosing.set(false);
  }
}