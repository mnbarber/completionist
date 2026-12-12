import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { AppNotification } from './models/notification';

// How often to check for new ones while the tab is open
const POLL_MS = 60_000;

@Injectable({ providedIn: 'root' })
export class Notifications {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/notifications`;

  readonly unread = signal(0);
  readonly items = signal<AppNotification[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  private timer?: ReturnType<typeof setInterval>;
  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') this.checkUnread();
  };

  // Starts checking the badge count; hidden tabs skip the check and catch up when shown
  start() {
    this.stop();
    this.checkUnread();
    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.checkUnread();
    }, POLL_MS);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener('visibilitychange', this.onVisible);
    this.unread.set(0);
    this.items.set([]);
  }

  checkUnread() {
    this.http.get<{ count: number }>(`${this.base}/unread`).subscribe({
      next: ({ count }) => this.unread.set(count),
      error: () => {}, // the badge just waits for the next check
    });
  }

  // Loads the list, then marks it all seen. Items keep their unread look until next time.
  open() {
    this.loading.set(true);
    this.error.set('');
    this.http.get<{ items: AppNotification[]; unread: number }>(this.base).subscribe({
      next: ({ items, unread }) => {
        this.items.set(items);
        this.loading.set(false);
        if (unread > 0) {
          this.http.post<void>(`${this.base}/read`, {}).subscribe({
            next: () => this.unread.set(0),
            error: () => {},
          });
        }
      },
      error: () => {
        this.error.set('Could not load notifications.');
        this.loading.set(false);
      },
    });
  }
}
