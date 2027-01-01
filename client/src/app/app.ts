import { Spinner } from './shared/spinner/spinner';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { SITE } from './site-config';
import { RouteAccess } from './app.routes';
import { CompletionApi } from './services/completion-api';
import { PeopleApi } from './services/people-api';
import { Auth } from './core/auth';
import { Login } from './features/login/login';
import { UsernameSetup } from './shared/username-setup/username-setup';
import { Theme } from './core/theme';
import { Toasts } from './shared/toasts/toasts';
import { PlexSync } from './services/plex-sync';
import { HardcoverSync } from './services/hardcover-sync';
import { SteamSync } from './services/steam-sync';
import { SteamDeck } from './shared/steam-deck/steam-deck';
import { BadgeWatcher } from './features/badges/badge-watcher';
import { BadgeUnlock } from './features/badges/badge-unlock';
import { NewPlays } from './shared/new-plays/new-plays';
import { NavSearch } from './shared/nav-search/nav-search';
import { NotificationBell } from './shared/notification-bell/notification-bell';
import { Notifications } from './core/notifications';
import { Tooltips } from './core/tooltips';

function activeAccess(root: ActivatedRouteSnapshot): RouteAccess {
  let access: RouteAccess = 'guest';
  let node: ActivatedRouteSnapshot | null = root;
  while (node) {
    if (node.data['access']) access = node.data['access'] as RouteAccess;
    node = node.firstChild;
  }
  return access;
}

@Component({
  selector: 'app-root',
  imports: [
    Spinner,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Login,
    UsernameSetup,
    Toasts,
    NewPlays,
    NavSearch,
    NotificationBell,
    BadgeUnlock,
    SteamDeck,
  ],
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

  private readonly nav = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => ({
        url: e.urlAfterRedirects,
        access: activeAccess(this.router.routerState.snapshot.root),
      }))
    ),
    {
      initialValue: {
        url: this.router.url,
        access: activeAccess(this.router.routerState.snapshot.root),
      },
    }
  );

  protected readonly url = computed(() => this.nav().url);
  protected readonly path = computed(() => this.url().split(/[?#]/)[0]);

  // About, FAQ and the rest show even when you're signed out
  protected readonly onPublicPage = computed(() => this.nav().access === 'public');

  // Signed out, on a page guests can read
  protected readonly guestCanSee = computed(() => this.nav().access !== 'private');

  protected retryProfile() {
    this.people.loadProfile();
  }

  constructor() {
    inject(Tooltips).start();

    // Once you've signed in on the login page, go back to where you were (or home)
    effect(() => {
      if (!this.auth.user() || this.path() !== '/login') return;
      const next = untracked(() => this.router.parseUrl(this.url()).queryParams['next']);
      const safe =
        typeof next === 'string' &&
        next.startsWith('/') &&
        !next.startsWith('//') &&
        !next.startsWith('/login');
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
