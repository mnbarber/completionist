import { Routes } from '@angular/router';
import { Feed } from './features/feed/feed';
import { Login } from './features/login/login';
import { LIBRARY_TABS } from './models/completion';

// Route access levels (read by App from the active route tree):
// - 'public': identical signed in or out, never waits for a profile (login, legal/info pages)
// - 'private': requires login; signed-out visitors see the login screen
// - 'guest' (default): readable signed out, personalized when signed in
export type RouteAccess = 'public' | 'guest' | 'private';

export const routes: Routes = [
  { path: '', component: Feed, data: { access: 'guest' satisfies RouteAccess } },
  { path: 'feed', redirectTo: '', pathMatch: 'full' },

  // My stuff is a page with its own tabs, and each tab is a child route
  {
    path: 'stuff',
    loadComponent: () => import('./features/my-stuff/my-stuff').then((m) => m.MyStuff),
    data: { access: 'private' satisfies RouteAccess },
    children: [
      { path: '', redirectTo: 'diary', pathMatch: 'full' },
      {
        path: 'diary',
        loadComponent: () => import('./features/diary/diary').then((m) => m.Diary),
      },
      ...LIBRARY_TABS.map((t) => ({
        path: t.slug,
        loadComponent: () => import('./features/library/library').then((m) => m.Library),
        data: { kind: t.kind },
      })),
      {
        path: 'collections',
        loadComponent: () =>
          import('./features/collections-page/collections-page').then((m) => m.CollectionsPage),
      },
    ],
  },

  // The old addresses still work
  { path: 'movies', redirectTo: 'stuff/movies', pathMatch: 'full' },
  { path: 'shows', redirectTo: 'stuff/shows', pathMatch: 'full' },
  { path: 'books', redirectTo: 'stuff/books', pathMatch: 'full' },
  { path: 'games', redirectTo: 'stuff/games', pathMatch: 'full' },
  { path: 'anime', redirectTo: 'stuff/anime', pathMatch: 'full' },
  { path: 'diary', redirectTo: 'stuff/diary', pathMatch: 'full' },
  { path: 'upcoming', redirectTo: '', pathMatch: 'full' },

  {
    path: 'shows/:completionId',
    loadComponent: () => import('./features/show-detail/show-detail').then((m) => m.ShowDetail),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'browse',
    loadComponent: () => import('./features/browse/browse').then((m) => m.Browse),
  },
  {
    path: 'details/:type/:id',
    loadComponent: () => import('./features/details/details').then((m) => m.Details),
  },
  {
    path: 'people',
    loadComponent: () => import('./features/people/people').then((m) => m.People),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'person/:id',
    loadComponent: () => import('./features/person-page/person-page').then((m) => m.PersonPage),
  },
  { path: 'collections', redirectTo: 'stuff/collections', pathMatch: 'full' },
  {
    path: 'collections/movie/:id',
    loadComponent: () => import('./features/collection-page/collection-page').then((m) => m.CollectionPage),
  },
  {
    path: 'stats',
    loadComponent: () => import('./features/stats/stats').then((m) => m.Stats),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'import',
    loadComponent: () => import('./features/data-import/data-import').then((m) => m.DataImport),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'plex',
    loadComponent: () => import('./features/plex-page/plex-page').then((m) => m.PlexPage),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'hardcover',
    loadComponent: () => import('./features/hardcover-page/hardcover-page').then((m) => m.HardcoverPage),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'steam',
    loadComponent: () => import('./features/steam-page/steam-page').then((m) => m.SteamPage),
    data: { access: 'private' satisfies RouteAccess },
  },
  {
    path: 'u/:username',
    loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
  },
  {
    path: 'u/:username/badges',
    loadComponent: () => import('./features/badges/badges-page').then((m) => m.BadgesPage),
  },
  {
    path: 'u/:username/recap/:year',
    loadComponent: () => import('./features/recap-page/recap-page').then((m) => m.RecapPage),
  },
  {
    path: 'u/:username/followers',
    loadComponent: () => import('./features/follow-list/follow-list').then((m) => m.FollowList),
    data: { kind: 'followers' },
  },
  {
    path: 'u/:username/following',
    loadComponent: () => import('./features/follow-list/follow-list').then((m) => m.FollowList),
    data: { kind: 'following' },
  },
  {
    path: 'lists',
    loadComponent: () => import('./features/lists/lists').then((m) => m.Lists),
  },
  {
    path: 'lists/:id',
    loadComponent: () => import('./features/list-page/list-page').then((m) => m.ListPage),
  },

  // Site info pages, which work while logged out
  { path: 'login', component: Login, data: { access: 'public' satisfies RouteAccess } },
  {
    path: 'about',
    loadComponent: () => import('./features/info-page/info-page').then((m) => m.InfoPage),
    data: { page: 'about', access: 'public' satisfies RouteAccess },
  },
  {
    path: 'faq',
    loadComponent: () => import('./features/info-page/info-page').then((m) => m.InfoPage),
    data: { page: 'faq', access: 'public' satisfies RouteAccess },
  },
  {
    path: 'contact',
    loadComponent: () => import('./features/info-page/info-page').then((m) => m.InfoPage),
    data: { page: 'contact', access: 'public' satisfies RouteAccess },
  },
  {
    path: 'privacy',
    loadComponent: () => import('./features/info-page/info-page').then((m) => m.InfoPage),
    data: { page: 'privacy', access: 'public' satisfies RouteAccess },
  },
  {
    path: 'terms',
    loadComponent: () => import('./features/info-page/info-page').then((m) => m.InfoPage),
    data: { page: 'terms', access: 'public' satisfies RouteAccess },
  },

  { path: '**', redirectTo: '' },
];
