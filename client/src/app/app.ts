import { Spinner } from './spinner/spinner';
import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SITE } from './site-config';

// Pages anyone can read, signed in or not
const PUBLIC_PAGES = ['/login', '/about', '/faq', '/contact', '/privacy', '/terms'];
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

  private readonly url = toSignal(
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

  private readonly path = computed(() => this.url().split(/[?#]/)[0]);

  // Signed out on the home page: a welcome, and what's popular
  protected readonly guestHome = computed(
    () => this.auth.ready() && !this.auth.user() && this.path() === '/'
  );

  protected retryProfile() {
    this.people.loadProfile();
  }

  constructor() {
    inject(Tooltips).start();

    // Once you've signed in on the login page, go home
    effect(() => {
      if (this.auth.user() && this.path() === '/login') void this.router.navigateByUrl('/');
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