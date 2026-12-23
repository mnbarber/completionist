import { Routes } from '@angular/router';
import { Browse } from './browse/browse';
import { DataImport } from './data-import/data-import';
import { Details } from './details/details';
import { Feed } from './feed/feed';
import { FollowList } from './follow-list/follow-list';
import { Library } from './library/library';
import { LIBRARY_TABS } from './models/completion';
import { MyStuff } from './my-stuff/my-stuff';
import { People } from './people/people';
import { PlexPage } from './plex-page/plex-page';
import { Profile } from './profile/profile';
import { ShowDetail } from './show-detail/show-detail';
import { Stats } from './stats/stats';
import { Lists } from './lists/lists';
import { ListPage } from './list-page/list-page';
import { PersonPage } from './person-page/person-page';
import { HardcoverPage } from './hardcover-page/hardcover-page';
import { SteamPage } from './steam-page/steam-page';
import { Login } from './login/login';
import { BadgesPage } from './badges/badges-page';
import { CollectionsPage } from './collections-page/collections-page';
import { CollectionPage } from './collection-page/collection-page';
import { InfoPage } from './info-page/info-page';

export const routes: Routes = [
  { path: '', component: Feed },
  { path: 'feed', redirectTo: '', pathMatch: 'full' },

  // My stuff is a page with its own tabs, and each tab is a child route
  {
    path: 'stuff',
    component: MyStuff,
    children: [
      { path: '', redirectTo: 'movies', pathMatch: 'full' },
      ...LIBRARY_TABS.map((t) => ({
        path: t.slug,
        component: Library,
        data: { kind: t.kind },
      })),
      { path: 'collections', component: CollectionsPage },
    ],
  },

  // The old addresses still work
  { path: 'movies', redirectTo: 'stuff/movies', pathMatch: 'full' },
  { path: 'shows', redirectTo: 'stuff/shows', pathMatch: 'full' },
  { path: 'books', redirectTo: 'stuff/books', pathMatch: 'full' },
  { path: 'games', redirectTo: 'stuff/games', pathMatch: 'full' },
  { path: 'anime', redirectTo: 'stuff/anime', pathMatch: 'full' },

  { path: 'shows/:completionId', component: ShowDetail },
  { path: 'browse', component: Browse },
  { path: 'details/:type/:id', component: Details },
  { path: 'people', component: People },
  { path: 'person/:id', component: PersonPage },
  { path: 'collections', redirectTo: 'stuff/collections', pathMatch: 'full' },
  { path: 'collections/movie/:id', component: CollectionPage },
  { path: 'stats', component: Stats },
  { path: 'import', component: DataImport },
  { path: 'plex', component: PlexPage },
  { path: 'hardcover', component: HardcoverPage },
  { path: 'steam', component: SteamPage },
  { path: 'u/:username', component: Profile },
  { path: 'u/:username/badges', component: BadgesPage },
  // Only downloaded when someone opens a recap, so it doesn't slow down everything else
  {
    path: 'u/:username/recap/:year',
    loadComponent: () => import('./recap-page/recap-page').then((m) => m.RecapPage),
  },
  { path: 'u/:username/followers', component: FollowList, data: { kind: 'followers' } },
  { path: 'u/:username/following', component: FollowList, data: { kind: 'following' } },
  { path: 'lists', component: Lists },
  { path: 'lists/:id', component: ListPage },

  // Site info pages, which work while logged out (see PUBLIC_PAGES in app.ts)
  { path: 'login', component: Login },
  { path: 'about', component: InfoPage, data: { page: 'about' } },
  { path: 'faq', component: InfoPage, data: { page: 'faq' } },
  { path: 'contact', component: InfoPage, data: { page: 'contact' } },
  { path: 'privacy', component: InfoPage, data: { page: 'privacy' } },
  { path: 'terms', component: InfoPage, data: { page: 'terms' } },

  { path: '**', redirectTo: '' },
];