import { Spinner } from './spinner/spinner';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SITE } from './site-config';

// Pages that show the same thing signed in or not, so they never wait for a profile
const PUBLIC_PAGES = ['/login', '/about', '/faq', '/contact', '/privacy', '/terms'];

// Pages about your own account, which ask a guest to log in.
// Everything else (titles, profiles, lists, browse...) guests can read.
const PRIVATE_PREFIXES = ['/stuff', '/stats', '/import', '/plex', '/hardcover', '/steam', '/shows/', '/people'];
import { CompletionApi } from './completion-api';
import { PeopleApi } from './people-api';
import { Auth } from './auth';
import { Login } from './login/login';
import { UsernameSetup } from './username-setup/username-setup';
import { Theme } from './theme';
import { Toasts } from './toasts/toasts';
import { PlexSync } from './plex-sync';
import { HardcoverSync } from './hardcover-sync';
import { SteamSync } from './steam-sync';
import { SteamDeck } from './steam-deck/steam-deck';
import { BadgeWatcher } from './badges/badge-watcher';
import { BadgeUnlock } from './badges/badge-unlock';
import { NewPlays } from './new-plays/new-plays';
import { NavSearch } from './nav-search/nav-search';
import { NotificationBell } from './notification-bell/notification-bell';
import { Notifications } from './notifications';
import { Tooltips } from './tooltips';

@Component({
  selector: 'app-root',
  imports: [Spinner, RouterOutlet, RouterLink, RouterLinkActive, Login, UsernameSetup, Toasts, NewPlays, NavSearch, NotificationBell, BadgeUnlock, SteamDeck],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private api = inject(CompletionApi);
  protected readonly people = inject(PeopleApi);
  protected readonly auth = inject(Auth);
  protected readonly theme = inject(Theme);
  protected readonly plexSync = inject(PlexSync);
  private readonly hardcoverSync = inject(HardcoverSync);
  protected readonly steamSync = inject(SteamSync);
  private readonly badges = inject(BadgeWatcher);
  private notifications = inject(Notifications);
  private router = inject(Router);

  protected readonly site = SITE;
  protected readonly year = new Date().getFullYear();

  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  // About, FAQ and the rest show even when you're signed out
  protected readonly onPublicPage = computed(() =>
    PUBLIC_PAGES.includes(this.url().split(/[?#]/)[0])
  );

  protected readonly path = computed(() => this.url().split(/[?#]/)[0]);

  // Signed out, on a page guests can read
  protected readonly guestCanSee = computed(
    () => !PRIVATE_PREFIXES.some((p) => this.path() === p || this.path().startsWith(p.endsWith('/') ? p : p + '/'))
  );

  protected retryProfile() {
    this.people.loadProfile();
  }

  constructor() {
    inject(Tooltips).start();

    // Once you've signed in on the login page, go back to where you were (or home)
    effect(() => {
      if (!this.auth.user() || this.path() !== '/login') return;
      const next = untracked(() => this.router.parseUrl(this.url()).queryParams['next']);
      const safe = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login');
      void this.router.navigateByUrl(safe ? next : '/');
    });

    // The bell only checks once you have a username, since that's when it shows
    effect(() => {
      if (this.people.username()) {
        this.notifications.start();
        this.badges.start();
      } else {
        this.notifications.stop();
        this.badges.stop();
      }
    });

    effect(() => {
      if (this.auth.user()) {
        this.api.load();
        this.people.loadProfile();
        void this.plexSync.init();
        void this.hardcoverSync.init();
        void this.steamSync.init();
      } else {
        this.api.clear();
        this.people.clearProfile();
        this.plexSync.reset();
        this.hardcoverSync.reset();
        this.steamSync.reset();
      }
    });
  }
}