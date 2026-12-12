import { Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CompletionApi } from './completion-api';
import { PeopleApi } from './people-api';
import { Auth } from './auth';
import { Login } from './login/login';
import { UsernameSetup } from './username-setup/username-setup';
import { Theme } from './theme';
import { Toasts } from './toasts/toasts';
import { PlexSync } from './plex-sync';
import { NewPlays } from './new-plays/new-plays';
import { NavSearch } from './nav-search/nav-search';
import { NotificationBell } from './notification-bell/notification-bell';
import { Notifications } from './notifications';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Login, UsernameSetup, Toasts, NewPlays, NavSearch, NotificationBell],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private api = inject(CompletionApi);
  protected readonly people = inject(PeopleApi);
  protected readonly auth = inject(Auth);
  protected readonly theme = inject(Theme);
  protected readonly plexSync = inject(PlexSync);
  private notifications = inject(Notifications);

  constructor() {
    // The bell only checks once you have a username, since that's when it shows
    effect(() => {
      if (this.people.username()) this.notifications.start();
      else this.notifications.stop();
    });

    effect(() => {
      if (this.auth.user()) {
        this.api.load();
        this.people.loadProfile();
        void this.plexSync.init();
      } else {
        this.api.clear();
        this.people.clearProfile();
        this.plexSync.reset();
      }
    });
  }
}