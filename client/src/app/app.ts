import { Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CompletionApi } from './completion-api';
import { PeopleApi } from './people-api';
import { Auth } from './auth';
import { Login } from './login/login';
import { UsernameSetup } from './username-setup/username-setup';
import { Theme } from './theme';
import { MEDIA_TABS } from './models/completion';
import { Toasts } from './toasts/toasts';
import { PlexSync } from './plex-sync';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Login, UsernameSetup, Toasts],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private api = inject(CompletionApi);
  protected readonly people = inject(PeopleApi);
  protected readonly auth = inject(Auth);
  protected readonly theme = inject(Theme);
  protected readonly plexSync = inject(PlexSync);
  protected readonly mediaTabs = MEDIA_TABS;

  constructor() {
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