import { Routes } from '@angular/router';
import { Home } from './home/home';
import { Feed } from './feed/feed';
import { People } from './people/people';
import { Profile } from './profile/profile';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'feed', component: Feed },
  { path: 'people', component: People },
  { path: 'u/:username', component: Profile },
  { path: '**', redirectTo: '' },
];