import { Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CompletionApi } from './completion-api';
import { PeopleApi } from './people-api';
import { Auth } from './auth';
import { Login } from './login/login';
import { UsernameSetup } from './username-setup/username-setup';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Login, UsernameSetup],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private api = inject(CompletionApi);
  protected readonly people = inject(PeopleApi);
  protected readonly auth = inject(Auth);

  constructor() {
    effect(() => {
      if (this.auth.user()) {
        this.api.load();
        this.people.loadProfile();
      } else {
        this.api.clear();
        this.people.clearProfile();
      }
    });
  }
}